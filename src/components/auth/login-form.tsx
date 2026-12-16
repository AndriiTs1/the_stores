"use client";

import { useRef, useState, type FormEvent } from "react";
import { getAuthMessages, type AuthLocale } from "@/lib/i18n-auth";
import { resolveLoginReturn } from "@/lib/login-return";
import { classifyLoginFailure } from "@/lib/login-error";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole } from "lucide-react";

function createLoginSchema(locale: AuthLocale) {
  const t = getAuthMessages(locale);

  return z.object({
    email: z.email(t.invalidEmail).trim().toLowerCase(),
    password: z.string().min(1, t.requiredPassword),
  });
}

type LoginValues = z.infer<ReturnType<typeof createLoginSchema>>;

export function LoginForm({
  returnTo = "/platform",
  onSuccess,
  onPendingChange,
  accountEmail,
  formId,
  externalSubmit = false,
  variant = "default",
  locale = "en",
}: {
  returnTo?: string;
  onSuccess?: () => void | Promise<void>;
  onPendingChange?: (pending: boolean) => void;
  accountEmail?: string;
  formId?: string;
  externalSubmit?: boolean;
  variant?: "default" | "storefront";
  locale?: AuthLocale;
}) {
  const storefront = variant === "storefront";
  const t = getAuthMessages(locale);
  const loginSchema = createLoginSchema(locale);
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  const submissionLock = useRef(false);
  const [submissionPending, setSubmissionPending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: "onBlur",
    ...(accountEmail !== undefined
      ? {
          values: {
            email: accountEmail,
            password: "",
          },
          resetOptions: {
            keepDirtyValues: true,
          },
        }
      : {}),
    defaultValues: {
      email: accountEmail ?? "",
      password: "",
    },
  });

  async function onSubmit(values: LoginValues) {
    setServerError("");

    const credentials = loginSchema.safeParse({
      ...values,
      email: accountEmail ?? values.email,
    });

    if (!credentials.success) {
      setServerError(t.invalidCredentials);
      return;
    }

    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(credentials.data),
      });

      if (!response.ok) {
        const errorBody: unknown = await response
          .clone()
          .json()
          .catch(() => null);

        const errorCode =
          typeof errorBody === "object" &&
          errorBody !== null &&
          "code" in errorBody &&
          typeof errorBody.code === "string"
            ? errorBody.code
            : undefined;

        const failure = classifyLoginFailure(
          response,
          errorCode,
        );

        if (failure.kind === "rateLimited") {
          setServerError(
            failure.retryAfterSeconds === null
              ? t.rateLimited
              : t.rateLimitedWithRetry.replace(
                  "{seconds}",
                  String(failure.retryAfterSeconds),
                ),
          );
        } else {
          setServerError(t[failure.kind]);
        }

        return;
      }

      if (onSuccess) {
        await onSuccess();
        return;
      }

      window.location.replace(
        resolveLoginReturn(returnTo),
      );
    } catch {
      setServerError(t.connectionError);
    }
  }

  async function submitOnce(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (submissionLock.current) {
      return;
    }

    submissionLock.current = true;
    setSubmissionPending(true);
    onPendingChange?.(true);

    try {
      await handleSubmit(onSubmit)(event);
    } catch {
      setServerError(t.unexpectedError);
    } finally {
      submissionLock.current = false;
      setSubmissionPending(false);
      onPendingChange?.(false);
    }
  }

  const pending = submissionPending || isSubmitting;

  return (
    <form
      method="post"
      id={formId}
      onSubmit={submitOnce}
      aria-busy={pending}
      noValidate
      className={storefront ? "flex h-full flex-col gap-4" : "space-y-5 sm:space-y-6"}
    >
      {accountEmail === undefined ? (
      <div className="space-y-2.5">
        <label
          htmlFor="login-email"
          className="block text-sm font-medium tracking-tight"
        >
          {t.emailLabel}
        </label>
        <input
          id="login-email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={storefront ? undefined : "name@company.com"}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "login-email-error" : undefined}
          className={storefront
            ? "input h-12 text-base"
            : "h-13 w-full rounded-xl border border-line bg-background px-4 text-sm outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-muted/70 hover:border-foreground/30 focus:border-foreground focus:ring-4 focus:ring-foreground/5 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/10"}
          {...register("email")}
        />
        {errors.email && (
          <p id="login-email-error" role="alert" className={storefront ? "text-xs leading-5 text-accent" : "text-xs leading-5 text-red-600"}>
            {errors.email.message}
          </p>
        )}
      </div>
      ) : (
        <input type="hidden" {...register("email")} />
      )}

      <div className="space-y-2.5">
        <label
          htmlFor="login-password"
          className="block text-sm font-medium tracking-tight"
        >
          {t.passwordLabel}
        </label>
        <div className="relative">
          <input
            id="login-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder={storefront ? undefined : t.passwordPlaceholder}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "login-password-error" : undefined}
            className={
              storefront
                ? "input h-12 pr-14 text-base"
                : externalSubmit
                ? "input h-12 w-full border-[#d4d4d4] bg-[#fafafa] pr-12 text-base xl:h-10 xl:text-sm"
                : "h-13 w-full rounded-xl border border-line bg-background px-4 pr-14 text-sm outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-muted/70 hover:border-foreground/30 focus:border-foreground focus:ring-4 focus:ring-foreground/5 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/10"
            }
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? t.hidePassword : t.showPassword}
            aria-pressed={showPassword}
            className={storefront
              ? "absolute top-0.5 right-0.5 flex size-11 items-center justify-center rounded-md text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground"
              : "absolute inset-y-1.5 right-2 flex w-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground"}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {errors.password && (
          <p id="login-password-error" role="alert" className={storefront ? "text-xs leading-5 text-accent" : "text-xs leading-5 text-red-600"}>
            {errors.password.message}
          </p>
        )}
      </div>

      {serverError && (
        <div
          role="alert"
          className={storefront
            ? "rounded-md border-l-2 border-accent bg-surface px-4 py-3 text-sm leading-relaxed text-foreground"
            : "rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"}
        >
          {serverError}
        </div>
      )}

      {!externalSubmit && (
<button
        type="submit"
        disabled={pending}
        className={storefront
          ? "btn btn-accent h-auto min-h-12 w-full leading-tight whitespace-normal! [overflow-wrap:anywhere]"
          : "flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition-[background-color,transform] duration-200 hover:bg-neutral-800 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"}
      >
        {pending ? (
          <>
            <LoaderCircle size={17} className="animate-spin" />
            {t.signingIn}
          </>
        ) : (
          <>
            {t.signIn}
            {!storefront && <ArrowRight size={17} />}
          </>
        )}
      </button>
)}

      {!externalSubmit && (
<div className={storefront ? "flex items-center justify-center gap-2 pt-1 text-xs text-muted @min-[450px]:mt-auto" : "flex items-center justify-center gap-2 pt-1 text-xs text-muted"}>
        <LockKeyhole size={13} aria-hidden="true" />
        <span>{t.secureAccess}</span>
      </div>
)}
    </form>
  );
}
