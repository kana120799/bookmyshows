import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getErrorMessage(
  err: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (typeof err === "string") {
    return err.trim() || fallback;
  }
  if (err instanceof Error) {
    return err.message.trim() || fallback;
  }
  if (err && typeof err === "object") {
    const record = err as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim();
    }
    if ("error" in record) {
      return getErrorMessage(record.error, fallback);
    }
  }
  return fallback;
}

//twMerge('bg-red-500 bg-blue-500')
// Resolves to 'bg-blue-500'

//clsx('text-center', { 'bg-red-500': isError })
// Produces 'text-center bg-red-500' if isError is true, or 'text-center' if false

//cn('text-center', { 'bg-red-500': isError }, 'p-4', 'bg-blue-500')
// If isError is true: Resolves to 'text-center bg-blue-500 p-4'
// (bg-red-500 is overridden by bg-blue-500)

//Before cn
//className={`text-center ${isError ? 'bg-red-500' : ''} ${isPrimary ? 'text-white' : 'text-gray-700'}`}

//After cn
//className={cn('text-center', { 'bg-red-500': isError, 'text-white': isPrimary, 'text-gray-700': !isPrimary })}
