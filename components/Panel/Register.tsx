import { loginWithCredentials } from "@/action/authAction";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormEvent, useState } from "react";
import { toast } from "sonner";

import { z } from "zod";

const registerSchema = z.object({
  firstname: z
    .string()
    .min(1, "First name is required")
    .refine(
      (value) => /^[A-Z][a-z]*$/.test(value),
      "First name must start with an uppercase letter followed by lowercase letters"
    ),
  lastname: z
    .string()
    .min(1, "Last name is required")
    .refine(
      (value) => /^[A-Z][a-z]*$/.test(value),
      "Last name must start with an uppercase letter followed by lowercase letters"
    ),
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
  // setIsLoginVisible: (value: boolean) => void;
  setToggleCredential: (value: boolean) => void;
  setIsLoading: (value: boolean) => void;
}

function Register({
  toggleCredential,
  setToggleCredential,
  // setIsLoginVisible,
  isLoading,
  setIsLoading,
}: LoginProps) {
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleRegister = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setErrors({});

    const formData = new FormData(e.currentTarget);
    const data = {
      firstname: formData.get("firstname") as string,
      lastname: formData.get("lastname") as string,
      email: formData.get("email") as string,
      password: formData.get("password") as string,
    };

    // Validate form data with Zod
    const validation = registerSchema.safeParse(data);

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
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.email,
          password: data.password,
          name: data.firstname.concat(" ", data.lastname),
        }),
      });

      if (res.ok) {
        await loginWithCredentials(data.email, data.password);
        setIsLoading(false);
        setToggleCredential(!toggleCredential);
      } else {
        const { error } = await res.json();
        toast.warning(error);
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      setIsLoading(false);
      toast.warning("An error occurred during registration");
    }
  };

  return (
    <div className="mx-auto rounded-2xl shadow-2xl p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full">
      <h2 className="text-xl font-bold text-center text-slate-900 dark:text-white mb-1">
        Create your account
      </h2>
      <p className="text-xs text-center text-slate-500 dark:text-slate-400 mb-6">
        Please provide your details below
      </p>

      <form className="space-y-4" onSubmit={handleRegister}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label
              htmlFor="firstname"
              className="text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              First Name
            </Label>
            <Input
              id="firstname"
              placeholder="Ankit"
              type="text"
              name="firstname"
              className="mt-1 h-10 text-sm"
            />
            {errors.firstname && (
              <p className="mt-1 text-xs text-rose-600">{errors.firstname}</p>
            )}
          </div>
          <div>
            <Label
              htmlFor="lastname"
              className="text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Last Name
            </Label>
            <Input
              id="lastname"
              placeholder="Sharma"
              type="text"
              name="lastname"
              className="mt-1 h-10 text-sm"
            />
            {errors.lastname && (
              <p className="mt-1 text-xs text-rose-600">{errors.lastname}</p>
            )}
          </div>
        </div>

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
            className="mt-1 h-10 text-sm"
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
            className="mt-1 h-10 text-sm"
          />
          {errors.password && (
            <p className="mt-1 text-xs text-rose-600">{errors.password}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className={`w-full flex justify-center py-2.5 px-4 rounded-xl shadow-sm text-sm font-semibold text-white bg-[#F84464] hover:bg-[#e13454] transition-colors ${
            isLoading ? "opacity-50 cursor-not-allowed" : ""
          }`}
        >
          {isLoading ? "Signing up..." : "Create Account"}
        </button>
        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Already have an account?{" "}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => setToggleCredential(!toggleCredential)}
            className="font-medium text-[#F84464] hover:underline"
          >
            Login
          </button>
        </p>
      </form>
    </div>
  );
}

export default Register;
