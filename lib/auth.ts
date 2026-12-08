import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/prisma";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { sendEmail } from "@/lib/mailer";
import {
  buildPasswordResetEmail,
  buildPasswordResetOtpEmail,
  buildVerificationEmail,
} from "@/lib/email-templates";

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60,
    },
  },
  socialProviders: {
    google: {
      enabled: Boolean(googleClientId && googleClientSecret),
      clientId: googleClientId,
      clientSecret: googleClientSecret,
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "PATIENT",
        input: false,
      },
      phone: {
        type: "string",
        required: false,
        input: true,
      },
      banned: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      banReason: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      const email = buildPasswordResetEmail({ name: user.name, url });
      void sendEmail({
        to: user.email,
        ...email,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    sendVerificationEmail: async ({ user, url }) => {
      const email = buildVerificationEmail({ name: user.name, url });
      void sendEmail({
        to: user.email,
        ...email,
      });
    },
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      storeOTP: "hashed",
      overrideDefaultEmailVerification: false,
      sendVerificationOTP: async ({ email, otp, type }) => {
        if (type === "forget-password") {
          const message = buildPasswordResetOtpEmail({
            otp,
            expiresMinutes: 10,
          });
          void sendEmail({
            to: email,
            ...message,
          });
          return;
        }

        const fallback = buildPasswordResetOtpEmail({
          otp,
          expiresMinutes: 10,
        });
        void sendEmail({
          to: email,
          subject: `${otp} is your Shuvo Clinic verification code`,
          html: fallback.html,
          text: fallback.text,
        });
      },
    }),
    nextCookies(),
  ],
});
