import { Worker, type Job } from "bullmq";
import { prisma } from "@/lib/prisma";
import { createRedisConnection } from "@/utils/redisClient";
import { sendEmail } from "@/lib/notifications/mailer";
import {
  NOTIFICATION_QUEUE,
  type ShowUpdatedJobData,
  type TicketConfirmationJobData,
} from "@/lib/queues/queues";
import { bullmqJobsCounter } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";

async function handleTicketConfirmation(data: TicketConfirmationJobData) {
  const booking = await prisma.booking.findUnique({
    where: { id: data.bookingId },
    include: {
      user: true,
      payment: true,
      ticket: true,
      seats: { include: { showSeat: true } },
      show: {
        include: {
          movie: true,
          cinemaHall: { include: { cinema: true } },
        },
      },
    },
  });

  if (!booking || booking.status !== "CONFIRMED" || booking.ticket) {
    return;
  }

  const seatLabels = booking.seats
    .map((s) => `${s.showSeat.row}${s.showSeat.column}`)
    .join(", ");
  const showTime = new Date(booking.show.startTime).toLocaleString();
  const cinemaName = booking.show.cinemaHall.cinema.name;
  const movieTitle = booking.show.movie.title;
  const amount = booking.payment?.amount ?? 0;

  const text = [
    `Hi ${booking.user.name},`,
    `Your booking (${booking.id}) is confirmed.`,
    `Movie: ${movieTitle}`,
    `Cinema: ${cinemaName} (${booking.show.cinemaHall.name})`,
    `Showtime: ${showTime}`,
    `Seats: ${seatLabels}`,
    `Amount Paid: Rs. ${amount.toFixed(2)}`,
  ].join("\n");

  const html = `
    <h2>Booking Confirmed</h2>
    <p>Hi ${booking.user.name},</p>
    <p>Your tickets for <strong>${movieTitle}</strong> are confirmed.</p>
    <ul>
      <li><strong>Booking ID:</strong> ${booking.id}</li>
      <li><strong>Cinema:</strong> ${cinemaName} (${booking.show.cinemaHall.name})</li>
      <li><strong>Showtime:</strong> ${showTime}</li>
      <li><strong>Seats:</strong> ${seatLabels}</li>
      <li><strong>Amount Paid:</strong> Rs. ${amount.toFixed(2)}</li>
    </ul>
  `;

  await sendEmail({
    to: booking.user.email,
    subject: `Ticket Confirmed: ${movieTitle}`,
    text,
    html,
  });

  await prisma.$transaction(async (tx) => {
    await tx.mailTicket.upsert({
      where: { bookingId: booking.id },
      update: {},
      create: {
        bookingId: booking.id,
        email: booking.user.email,
      },
    });

    await tx.notification.create({
      data: {
        userId: booking.userId,
        content: `Tickets confirmed for ${movieTitle} (${seatLabels}) at ${cinemaName}.`,
      },
    });
  });
}

async function handleShowUpdated(data: ShowUpdatedJobData) {
  const show = await prisma.show.findUnique({
    where: { id: data.showId },
    include: {
      movie: true,
      cinemaHall: { include: { cinema: true } },
    },
  });

  if (!show) return;

  const users = await prisma.user.findMany({
    where: { notificationsEnabled: true },
    select: { id: true, email: true, name: true },
  });

  const formattedTime = new Date(data.newStartTime).toLocaleString();
  const cinemaName = show.cinemaHall.cinema.name;

  for (const user of users) {
    const text = `Hi ${user.name}, the show for "${show.movie.title}" at ${cinemaName} has been updated to ${formattedTime}.`;
    await sendEmail({
      to: user.email,
      subject: `Show Schedule Updated: ${show.movie.title}`,
      text,
      html: `<p>${text}</p>`,
    });
  }
}

export function startNotificationWorker(): Worker {
  const worker = new Worker(
    NOTIFICATION_QUEUE,
    async (job: Job<TicketConfirmationJobData | ShowUpdatedJobData>) => {
      if (job.name === "send-ticket-confirmation") {
        await handleTicketConfirmation(job.data as TicketConfirmationJobData);
        return;
      }
      if (job.name === "show-updated") {
        await handleShowUpdated(job.data as ShowUpdatedJobData);
        return;
      }
      throw new Error(`Unknown notification job: ${job.name}`);
    },
    {
      connection: createRedisConnection({ forBullMQ: true }),
      concurrency: 5,
    }
  );

  worker.on("completed", () => {
    bullmqJobsCounter.inc({ queue: NOTIFICATION_QUEUE, status: "completed" });
  });

  worker.on("failed", (job, err) => {
    bullmqJobsCounter.inc({ queue: NOTIFICATION_QUEUE, status: "failed" });
    logger.error("Notification job failed", {
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
      error: err,
    });
  });

  return worker;
}
