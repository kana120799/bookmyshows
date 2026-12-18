import { MovieType, MovieFilters } from "@/types/movieType";
import { prisma } from "@/lib/prisma";
import Fuse from "fuse.js";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import {
  getCached,
  invalidateCache,
  invalidatePattern,
  movieByIdCacheKey,
  movieListCacheKey,
  setCached,
} from "@/lib/redis/cache";
import { redisCacheCounter } from "@/lib/metrics";

export async function addMovie(input: MovieType): Promise<NextResponse> {
  console.log(input);
  await invalidatePattern("movies:list:*");
  return NextResponse.json({ message: "Data Added" }, { status: 200 });
}

export async function deleteMovie(movieId: string): Promise<NextResponse> {
  await prisma.movie.delete({
    where: { id: movieId },
  });

  await Promise.all([
    invalidateCache(movieByIdCacheKey(movieId)),
    invalidatePattern("movies:list:*"),
  ]);

  return NextResponse.json(
    { message: "Movie deleted successfully" },
    { status: 200 }
  );
}

export async function getMovieById(movieId: string): Promise<NextResponse> {
  const cacheKey = movieByIdCacheKey(movieId);
  const cached = await getCached<{ data: unknown }>(cacheKey);
  if (cached) {
    return NextResponse.json(cached, { status: 200 });
  }

  const data = await prisma.movie.findFirst({
    where: { id: movieId },
  });
  if (!data) {
    return NextResponse.json({ error: "Movie not found" }, { status: 404 });
  }
  const payload = { data };
  await setCached(cacheKey, payload, 600);
  return NextResponse.json(payload, { status: 200 });
}

export async function fetchMovies(
  search?: string,
  language?: string,
  genre?: string,
  page: number = 1,
  limit: number = 6
) {
  try {
    const cacheKey = movieListCacheKey({
      search,
      language,
      genre,
      page,
      limit,
    });
    const cached = await getCached<Record<string, unknown>>(cacheKey);
    if (cached) {
      redisCacheCounter.inc({ cache: "movies", outcome: "hit" });
      return NextResponse.json(cached, { status: 200 });
    }
    redisCacheCounter.inc({ cache: "movies", outcome: "miss" });

    const filters: Prisma.MovieWhereInput = {
      language: language
        ? { equals: language, mode: "insensitive" }
        : undefined,
      genre: genre ? { has: genre } : undefined,
    };

    const cleanedFilters = Object.fromEntries(
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      Object.entries(filters).filter(([_, value]) => value !== undefined)
    );

    const allMovies = await prisma.movie.findMany({
      where: cleanedFilters,
      orderBy: { releaseDate: "desc" },
    });

    let filteredMovies = allMovies;

    if (search) {
      const fuse = new Fuse(allMovies, {
        keys: [
          { name: "title", weight: 0.7 },
          { name: "description", weight: 0.3 },
        ],
        ignoreLocation: true,
        includeScore: true,
        threshold: 0.6,
        distance: 100,
      });

      const result = fuse.search(search);
      filteredMovies = result.map((r) => r.item);
    }

    const total = filteredMovies.length;
    const skip = (page - 1) * limit;
    const paginatedMovies = filteredMovies.slice(skip, skip + limit);
    const responseBody = {
      data: paginatedMovies,
      page,
      limit,
      total,
      hasMore: skip + paginatedMovies.length < total,
    };

    await setCached(cacheKey, responseBody, 300);

    return NextResponse.json(responseBody, { status: 200 });
  } catch (error) {
    console.error("Error fetching movies:", error);
    return NextResponse.json(
      { message: "Error fetching movies", error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function getMovieBySearch(search?: string) {
  const filters: MovieFilters = {
    OR: search
      ? [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ]
      : undefined,
  };

  return NextResponse.json(
    {
      data: filters,
    },
    { status: 200 }
  );
}

// Get Movie getMoviesWithShows

export async function getMoviesWithRegionShows(
  city?: string
): Promise<NextResponse> {
  // const start = Date.now();
  const movies = await prisma.movie.findMany({
    where: {
      shows: {
        some: {
          cinemaHall: {
            cinema: {
              address: city
                ? {
                  city: {
                    equals: city,
                    mode: "insensitive",
                  },
                }
                : undefined,
            },
          },
        },
      },
    },
    orderBy: {
      releaseDate: "desc",
    },
  });

  // const duration = (Date.now() - start) / 1000;

  if (!movies.length) {
    // httpRequestDuration.labels("POST", "/api/movie", "500").observe(duration);
    throw new Error(`No movies with shows found${city ? ` in ${city}` : ""}`);
  }

  // httpRequestDuration.labels("POST", "/api/movie", "200").observe(duration);
  return NextResponse.json({ data: movies }, { status: 200 });
}

export async function getAdminBooking(
  page: number = 1,
  limit: number = 10
): Promise<NextResponse> {
  const skip = (page - 1) * limit;

  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      skip,
      take: limit,
      include: {
        user: true,
        show: {
          include: {
            movie: true,
            cinemaHall: true,
          },
        },
        seats: {
          include: {
            showSeat: true,
          },
        },
        payment: true,
      },
    }),
    prisma.booking.count(),
  ]);

  if (!bookings) {
    throw new Error("Failed to fetch bookings");
  }

  return NextResponse.json(
    {
      data: bookings,
      total,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
    },
    { status: 200 }
  );
}

export async function getAdminBookingByID({
  bookingId,
}: {
  bookingId: string;
}): Promise<NextResponse> {
  const bookings = await prisma.booking.findFirst({
    where: { id: bookingId },
    include: {
      user: true,
      show: {
        include: {
          movie: true,
          cinemaHall: true,
        },
      },
      seats: {
        include: {
          showSeat: true,
        },
      },
      payment: true,
      ticket: true,
    },
  });
  if (!bookings) {
    throw new Error("Failed to fetch bookings");
  }
  return NextResponse.json({ data: bookings }, { status: 200 });
}

// export async function uploadMovie(
//   movieId: string,
//   file: File
// ): Promise<NextResponse> {
//   const bytes = await file.arrayBuffer();
//   const buffer = Buffer.from(bytes);

//   const movieExists = await prisma.movie.findUnique({
//     where: {
//       id: movieId,
//     },
//   });

//   if (movieExists) {
//     const uploadResponse = await new Promise<CloudinaryUploadResponse>(
//       (resolve, reject) => {
//         cloudinary.uploader
//           .upload_stream(
//             { resource_type: "auto", folder: "bookmyshow/movies" },
//             (
//               error: CloudinaryError | undefined,
//               result: CloudinaryUploadResponse | undefined
//             ) => {
//               if (error) reject(error);
//               else if (result) resolve(result);
//               else reject(new Error("Upload failed without error"));
//             }
//           )
//           .end(buffer);
//       }
//     );

//     const imageUrl: string = uploadResponse.secure_url;
//     await prisma.movie.update({
//       where: {
//         id: movieId,
//       },
//       data: {
//         Poster: imageUrl,
//       },
//     });
//   } else {
//     throw new Error(`Movie with ID ${movieId} not found`);
//   }

//   return NextResponse.json(
//     { message: "url uploaded successfully" },
//     { status: 200 }
//   );
// }
