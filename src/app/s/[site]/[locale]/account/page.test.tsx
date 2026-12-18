import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCustomerProfile: vi.fn(),
  getStoreAndLocale: vi.fn(),
  getDeliveryMarket: vi.fn(),
}));

vi.mock("@/lib/customer-profile-read-service", () => ({
  getCustomerProfile: mocks.getCustomerProfile,
}));

vi.mock("@/lib/tenant", () => ({
  getStoreAndLocale: mocks.getStoreAndLocale,
  getBase: async () => "/s/demo",
  languageAlternates: async () => ({}),
}));

vi.mock("@/lib/account-panel-state", () => ({
  getAccountView: async () => ({ state: "AUTHORIZED", binding: "page-binding" }),
}));

vi.mock("@/lib/delivery-market", () => ({
  getDeliveryMarket: mocks.getDeliveryMarket,
}));

vi.mock("@/components/account-entry-screen", () => ({
  AccountEntryScreen: ({ returnTo }: { returnTo: string }) =>
    React.createElement("div", {
      "data-testid": "sign-in",
      "data-return-to": returnTo,
    }),
}));

vi.mock("@/components/account-sidebar", () => ({
  AccountSidebar: ({ signOutTo }: { signOutTo?: string }) =>
    React.createElement("nav", {
      "data-testid": "account-sidebar",
      "data-sign-out-to": signOutTo,
    }),
}));

vi.mock("@/components/account-content", () => ({
  AccountContent: () => null,
}));

vi.mock("@/components/account-details-form", () => ({
  AccountDetailsForm: ({
    canSave,
    initialValues,
    viewBinding,
  }: {
    canSave: boolean;
    initialValues: { firstName: string };
    viewBinding: string | null;
  }) =>
    React.createElement("div", {
      "data-testid": "account-details",
      "data-can-save": String(canSave),
      "data-first-name": initialValues.firstName,
      "data-view-binding": viewBinding,
    }),
}));

// The guard's showing: records the binding it is confirmed with, renders the content as the server does.
vi.mock("@/components/account-session-guard", () => ({
  PersonalContent: ({ binding, children }: { binding: string | null; children: React.ReactNode }) =>
    React.createElement("div", { "data-guard-binding": binding }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

import AccountPage from "./page";
import { getSignOutMessages } from "@/lib/i18n-sign-out";

const locales = ["de", "fr", "it", "en"] as const;

const verificationTitles = {
  de: "E-Mail-Adresse bestätigen",
  fr: "Confirmez votre adresse e-mail",
  it: "Conferma il tuo indirizzo e-mail",
  en: "Verify your email address",
};

const loadErrorCopy = {
  de: {
    title: "Ihr Konto konnte nicht geladen werden",
    retry: "Erneut versuchen",
  },
  fr: {
    title: "Impossible de charger votre compte",
    retry: "Réessayer",
  },
  it: {
    title: "Impossibile caricare il tuo account",
    retry: "Riprova",
  },
  en: {
    title: "Unable to load your account",
    retry: "Try again",
  },
};

const values = {
  firstName: "SyntheticCustomer",
  lastName: "Test",
  email: "customer@example.invalid",
  salutation: "",
  phone: "",
  country: "CH",
  city: "",
  zip: "",
  street: "",
  addressDetails: "",
};

beforeEach(() => {
  vi.resetAllMocks();

  mocks.getDeliveryMarket.mockReturnValue({
    all: [],
  });
});

async function renderAccount(
  locale: (typeof locales)[number],
) {
  mocks.getStoreAndLocale.mockResolvedValue({
    store: {
      slug: "demo",
      locales,
    },
    locale,
  });

  const element = await AccountPage({
    params: Promise.resolve({
      site: "demo",
      locale,
    }),
    searchParams: Promise.resolve({}),
  });

  // The page hands over to the shared server component AccountScreen (async): render what it returns.
  const screen = element as React.ReactElement<Record<string, unknown>, (props: Record<string, unknown>) => Promise<React.ReactElement>>;
  return renderToStaticMarkup(await screen.type(screen.props));
}

function expectRestricted(markup: string) {
  expect(markup).not.toContain(
    'data-testid="account-sidebar"',
  );
  expect(markup).not.toContain(
    'data-testid="account-details"',
  );
  expect(markup).not.toContain("SyntheticCustomer");
  expect(mocks.getDeliveryMarket).not.toHaveBeenCalled();
  for (const locale of locales) {
    expect(markup).not.toContain(`>${getSignOutMessages(locale).signOut}</button>`);
  }
}

describe.each(locales)(
  "Account access states: %s",
  (locale) => {
    it("renders sign-in for anonymous visitors", async () => {
      mocks.getCustomerProfile.mockResolvedValue({
        ok: false,
        code: "UNAUTHORIZED",
      });

      const markup = await renderAccount(locale);

      expect(markup).toContain('data-testid="sign-in"');
      expect(markup).toContain(
        `data-return-to="/s/demo/${locale}/account"`,
      );

      expectRestricted(markup);
    });

    it("renders a dedicated unverified email state", async () => {
      mocks.getCustomerProfile.mockResolvedValue({
        ok: false,
        code: "EMAIL_NOT_VERIFIED",
      });

      const markup = await renderAccount(locale);

      expect(markup).toContain(
        'id="account-verification-title"',
      );
      expect(markup).toContain(
        'aria-labelledby="account-verification-title"',
      );
      expect(markup).toContain(
        verificationTitles[locale],
      );
      expect(markup).not.toContain(
        'data-testid="sign-in"',
      );

      expectRestricted(markup);
    });

    it("fails closed when profile loading fails", async () => {
      mocks.getCustomerProfile.mockRejectedValue(
        new Error("SYNTHETIC_DATABASE_FAILURE"),
      );

      const logger = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      try {
        const markup = await renderAccount(locale);

        expect(markup).toContain(
          'id="account-access-title"',
        );

        expect(markup).toContain(
          loadErrorCopy[locale].title,
        );
        expect(markup).toContain(
          loadErrorCopy[locale].retry,
        );
        expect(markup).toContain('type="button"');
        expect(markup).toContain('aria-busy="false"');
        expect(markup).not.toContain("disabled=");

        expect(markup).not.toContain(
          'data-testid="sign-in"',
        );
        expect(markup).not.toContain(
          'id="account-verification-title"',
        );
        expect(markup).not.toContain(
          "SYNTHETIC_DATABASE_FAILURE",
        );

        expectRestricted(markup);
      } finally {
        logger.mockRestore();
      }
    });

    it("restores the workspace after a successful subsequent read", async () => {
      mocks.getCustomerProfile
        .mockRejectedValueOnce(
          new Error("SYNTHETIC_DATABASE_FAILURE"),
        )
        .mockResolvedValueOnce({
          ok: true,
          hasProfile: true,
          values,
        });

      const logger = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      try {
        const failed = await renderAccount(locale);

        expect(failed).toContain(
          'id="account-access-title"',
        );
        expectRestricted(failed);

        const recovered = await renderAccount(locale);

        expect(recovered).toContain(
          'data-testid="account-details"',
        );
        expect(recovered).toContain(
          'data-can-save="true"',
        );
        expect(recovered).toContain(
          'data-first-name="SyntheticCustomer"',
        );
        expect(recovered).not.toContain(
          'id="account-access-title"',
        );
        expect(recovered).not.toContain(
          'data-testid="sign-in"',
        );
        expect(mocks.getCustomerProfile)
          .toHaveBeenCalledTimes(2);
      } finally {
        logger.mockRestore();
      }
    });

    it("renders the authorized customer workspace", async () => {
      mocks.getCustomerProfile.mockResolvedValue({
        ok: true,
        hasProfile: true,
        values,
      });

      const markup = await renderAccount(locale);

      expect(markup).toContain(
        'data-testid="account-sidebar"',
      );
      expect(markup).toContain(
        'data-testid="account-details"',
      );
      expect(markup).toContain(
        'data-can-save="true"',
      );
      expect(markup).toContain(
        'data-first-name="SyntheticCustomer"',
      );
      expect(markup).toContain(
        'data-view-binding="page-binding"',
      );
      // The guard confirms the showing with the same binding the form saves with: this render's.
      expect(markup).toContain('data-guard-binding="page-binding"');
      expect(markup.indexOf('data-guard-binding')).toBeLessThan(markup.indexOf('data-testid="account-details"'));
      expect(markup).not.toContain(
        'data-testid="sign-in"',
      );
      expect(markup).not.toContain(
        'id="account-verification-title"',
      );
    });

    it("signs out from the sidebar (md+) and once at the end of the page on phones", async () => {
      mocks.getCustomerProfile.mockResolvedValue({
        ok: true,
        hasProfile: true,
        values,
      });

      const markup = await renderAccount(locale);
      const label = `>${getSignOutMessages(locale).signOut}</button>`;

      expect(markup).toContain(
        `data-sign-out-to="/s/demo/${locale}/account"`,
      );
      expect(markup.split(label)).toHaveLength(2);

      const signOutAt = markup.indexOf(label);
      expect(signOutAt).toBeGreaterThan(
        markup.indexOf('data-testid="account-details"'),
      );
      expect(markup).toContain(
        '<div class="mt-8 border-t border-line pt-6 md:hidden">',
      );
      const button = markup.slice(markup.lastIndexOf("<button", signOutAt), signOutAt);
      expect(button).toContain("btn-ghost");
      expect(button).toContain("min-h-12");
      expect(button).toContain("w-full");
    });
  },
);
