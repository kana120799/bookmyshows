import { loginWithCredentials, loginWithGoogle } from "@/action/authAction";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import React, { FormEvent, useState } from "react";
import { z } from "zod";

const loginSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Invalid email address")
    .refine((value) => value.endsWith("@gmail.com"), {
      message: "Email must end with @gmail.com",
    }),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number")
    .regex(
      /[@$!%*?&]/,
      "Password must contain at least one special character (@$!%*?&)"
    ),
});

interface LoginProps {
  toggleCredential: boolean;
  isLoading: boolean;
  setIsLoginVisible: (value: boolean) => void;
  setToggleCredential: (value: boolean) => void;
  setIsLoading: (value: boolean) => void;
}

function Login({
  toggleCredential,
  setToggleCredential,
  setIsLoginVisible,
  setIsLoading,
  isLoading,
}: LoginProps) {
  const { update } = useSession();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const router = useRouter();

  // const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
  //   e.preventDefault();
  //   setIsLoading(true);
  //   setErrors({});

  //   const formData = new FormData(e.currentTarget);
  //   const data = {
  //     email: formData.get("email") as string,
  //     password: formData.get("password") as string,
  //   };

  //   const validation = loginSchema.safeParse(data);

  //   if (!validation.success) {
  //     const fieldErrors: Record<string, string> = {};
  //     validation.error.issues.forEach((issue) => {
  //       fieldErrors[issue.path[0]] = issue.message;
  //     });
  //     setErrors(fieldErrors);
  //     setIsLoading(false);
  //     return;
  //   }

  //   try {
  //     await loginWithCredentials(data.email, data.password);
  //     setIsLoginVisible(false);
  //     await update(); // Ensure session is updated
  //     router.push("/");
  //     // router.refresh();  // forcing a re-render
  //     // eslint-disable-next-line @typescript-eslint/no-unused-vars
  //   } catch (error) {
  //     setErrors({
  //       general: "Login failed. Please check your credentials and try again.",
  //     });
  //     setIsLoading(false);
  //   }
  // };

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setErrors({});

    const formData = new FormData(e.currentTarget);
    const data = {
      email: formData.get("email") as string,
      password: formData.get("password") as string,
    };

    const validation = loginSchema.safeParse(data);

    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      validation.error.issues.forEach((issue) => {
        fieldErrors[issue.path[0]] = issue.message;
      });
      setErrors(fieldErrors);
      setIsLoading(false);
      return;
    }

    try {
      await loginWithCredentials(data.email, data.password);

      // Update the session and wait for it to complete
      const updatedSession = await update();

      if (updatedSession?.user) {
        setIsLoginVisible(false);
        if (updatedSession.user.role === "ADMIN") {
          router.push("/admin/cinema");
        } else {
          router.refresh();
        }
      } else {
        throw new Error("Session update failed");
      }
    } catch (error) {
      console.log(error);
      setErrors({
        general: "Login failed. Please check your credentials and try again.",
      });
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto rounded-2xl shadow-2xl p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full">
      <h2 className="text-xl font-bold text-center text-slate-900 dark:text-white mb-6">
        Sign in to BookMyShow
      </h2>
      <form className="space-y-4" onSubmit={handleLogin}>
        <div>
          <Label
            htmlFor="email"
            className="text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Email Address
          </Label>
          <Input
            id="email"
            placeholder="you@gmail.com"
            type="email"
            name="email"
            className="mt-1.5 h-10 text-sm"
          />
          {errors.email && (
            <p className="mt-1 text-xs text-rose-600">{errors.email}</p>
          )}
        </div>

        <div>
          <Label
            htmlFor="password"
            className="text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Password
          </Label>
          <Input
            id="password"
            placeholder="••••••••"
            type="password"
            name="password"
            className="mt-1.5 h-10 text-sm"
          />
          {errors.password && (
            <p className="mt-1 text-xs text-rose-600">{errors.password}</p>
          )}
        </div>

        {errors.general && (
          <p className="text-xs text-rose-600 text-center">{errors.general}</p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className={`w-full flex justify-center py-2.5 px-4 rounded-xl shadow-sm text-sm font-semibold text-white bg-[#F84464] hover:bg-[#e13454] transition-colors ${
            isLoading ? "opacity-50 cursor-not-allowed" : ""
          }`}
        >
          {isLoading ? "Signing in..." : "Sign in"}
        </button>

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Don&apos;t have an account?{" "}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => setToggleCredential(!toggleCredential)}
            className="font-medium text-[#F84464] hover:underline"
          >
            Register
          </button>
        </p>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200 dark:border-slate-700"></div>
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="px-2 bg-white dark:bg-slate-900 text-slate-500">
              Or continue with
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={loginWithGoogle}
          className="w-full flex items-center justify-center px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="mr-2"
          >
            <path stroke="none" d="M0 0h24v24H0z" fill="none" />
            <path d="M12 2a9.96 9.96 0 0 1 6.29 2.226a1 1 0 0 1 .04 1.52l-1.51 1.362a1 1 0 0 1 -1.265 .06a6 6 0 1 0 2.103 6.836l.001 -.004h-3.66a1 1 0 0 1 -.992 -.883l-.007 -.117v-2a1 1 0 0 1 1 -1h6.945a1 1 0 0 1 .994 .89c.04 .367 .061 .737 .061 1.11c0 5.523 -4.477 10 -10 10s-10 -4.477 -10 -10s4.477 -10 10 -10z" />
          </svg>
          Continue with Google
        </button>
      </form>
    </div>
  );
}

export default Login;
