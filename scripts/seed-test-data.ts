import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { SeatType } from "@prisma/client";
import { prisma } from "../lib/prisma";

interface LayoutSeat {
  id: string;
  type: SeatType;
}

interface LayoutFile {
  seats: Record<string, Array<LayoutSeat | null>>;
  totalSeats: number;
}

const CITY_CINEMA_SEEDS = [
  {
    city: "Bangalore",
    state: "Karnataka",
    zipCode: "560001",
    cinemaName: "Cinepolis Orion Mall",
    street: "Dr Rajkumar Road, Malleswaram",
    hallName: "Screen 2 - Dolby",
    layoutFile: "layout2.json",
  },
  {
    city: "Hyderabad",
    state: "Telangana",
    zipCode: "500034",
    cinemaName: "PVR Next Galleria",
    street: "Punjagutta Main Road",
    hallName: "Audi 1 - IMAX",
    layoutFile: "layout3.json",
  },
  {
    city: "Pune",
    state: "Maharashtra",
    zipCode: "411004",
    cinemaName: "INOX Bund Garden",
    street: "Bund Garden Road",
    hallName: "Audi 3",
    layoutFile: "layout1.json",
  },
  {
    city: "Chennai",
    state: "Tamil Nadu",
    zipCode: "600006",
    cinemaName: "Sathyam Cinemas",
    street: "Royapettah High Road",
    hallName: "Main Screen",
    layoutFile: "layout2.json",
  },
  {
    city: "Kolkata",
    state: "West Bengal",
    zipCode: "700016",
    cinemaName: "INOX South City",
    street: "Prince Anwar Shah Road",
    hallName: "Audi 1",
    layoutFile: "layout3.json",
  },
];

function loadLayout(fileName: string): {
  layout: Record<string, Array<LayoutSeat | null>>;
  totalSeats: number;
} {
  const fullPath = path.join(process.cwd(), "static-data", fileName);
  const raw = JSON.parse(fs.readFileSync(fullPath, "utf8")) as LayoutFile;
  const normalizedSeats: Record<string, Array<LayoutSeat | null>> = {};

  for (const [row, rowSeats] of Object.entries(raw.seats)) {
    normalizedSeats[row.toUpperCase()] = rowSeats;
  }

  return { layout: normalizedSeats, totalSeats: raw.totalSeats };
}

function buildSeatRows(
  showId: string,
  layout: Record<string, Array<LayoutSeat | null>>
) {
  const prices: Record<SeatType, number> = {
    VIP: 450,
    PREMIUM: 280,
    REGULAR: 160,
  };

  return Object.entries(layout).flatMap(([row, seats]) =>
    seats
      .filter((seat): seat is LayoutSeat => seat !== null)
      .map((seat) => ({
        showId,
        row: row.toUpperCase(),
        column: seat.id,
        type: seat.type,
        price: prices[seat.type],
        isReserved: false,
        status: "AVAILABLE",
      }))
  );
}

async function main() {
  const movies = await prisma.movie.findMany({
    orderBy: { rating: "desc" },
    take: 8,
  });

  if (movies.length === 0) {
    console.log("No movies in database to attach shows to.");
    return;
  }

  // Ensure every city has at least one seeded cinema + hall from static-data layouts.
  for (const seed of CITY_CINEMA_SEEDS) {
    const existingCinema = await prisma.cinema.findFirst({
      where: {
        name: seed.cinemaName,
        address: { city: { equals: seed.city, mode: "insensitive" } },
      },
      include: { halls: true },
    });

    if (!existingCinema) {
      const { layout, totalSeats } = loadLayout(seed.layoutFile);
      await prisma.cinema.create({
        data: {
          name: seed.cinemaName,
          address: {
            create: {
              street: seed.street,
              city: seed.city,
              state: seed.state,
              zipCode: seed.zipCode,
            },
          },
          halls: {
            create: {
              name: seed.hallName,
              layout: layout as unknown as object,
              totalSeats,
            },
          },
        },
      });
      console.log(`Created cinema ${seed.cinemaName} in ${seed.city}`);
    }
  }

  const allHalls = await prisma.cinemaHall.findMany({
    include: { cinema: { include: { address: true } } },
  });

  const now = new Date();
  const baseHours = [13, 17, 20];
  let createdShows = 0;

  for (let i = 0; i < allHalls.length; i++) {
    const hall = allHalls[i];
    const layout = (hall.layout ?? {}) as Record<
      string,
      Array<LayoutSeat | null>
    >;

    // Assign 2 distinct movies with future showtimes per hall if not already scheduled.
    for (let mOffset = 0; mOffset < 2; mOffset++) {
      const movie = movies[(i + mOffset) % movies.length];
      const hour = baseHours[(i + mOffset) % baseHours.length];
      const startTime = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        hour,
        30,
        0
      );

      const exists = await prisma.show.findFirst({
        where: {
          movieId: movie.id,
          cinemaHallId: hall.id,
          startTime,
        },
      });
      if (exists) continue;

      const show = await prisma.show.create({
        data: {
          movieId: movie.id,
          cinemaHallId: hall.id,
          startTime,
        },
      });

      const seatRows = buildSeatRows(show.id, layout);
      if (seatRows.length > 0) {
        await prisma.showSeat.createMany({ data: seatRows });
      }
      createdShows += 1;
    }
  }

  console.log(`Additive seed complete. Created ${createdShows} new shows.`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
