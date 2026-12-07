import { cloneElement, isValidElement, useId, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { CheckCircle2, LoaderCircle, Lock } from "lucide-react";

const FORM_ENDPOINT = "https://api.web3forms.com/submit";
const FORM_ACCESS_KEY = import.meta.env["VITE_WEB3FORMS_ACCESS_KEY"] ?? "";

type CardBrand = "Visa" | "Mastercard" | "American Express" | "Discover" | "Card";

type Fields = {
  name: string;
  email: string;
  phone: string;
  cardholder: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
};

type Receipt = {
  name: string;
  brand: CardBrand;
  last4: string;
};

const FIELD_DOM_ID: Record<keyof Fields, string> = {
  name: "name",
  email: "email",
  phone: "phone",
  cardholder: "holder",
  cardNumber: "pan",
  expiry: "exp",
  cvv: "code",
};

const AUTHORIZATION_TEXT =
  "I hereby authorize Karpo Travel Inc. and/or its designated travel suppliers to charge the provided payment method for the agreed-upon amount. I confirm that I am the authorized cardholder or have obtained the cardholder’s permission to use this payment method. I acknowledge and agree to the applicable booking, cancellation, refund, and change policies communicated to me prior to payment.";

const EMPTY: Fields = {
  name: "",
  email: "",
  phone: "",
  cardholder: "",
  cardNumber: "",
  expiry: "",
  cvv: "",
};

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

export function cardBrand(digits: string): CardBrand {
  if (/^3[47]/.test(digits)) return "American Express";
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^(6011|65|64[4-9])/.test(digits)) return "Discover";
  return "Card";
}

function formatCardNumber(value: string) {
  const digits = digitsOnly(value).slice(0, 19);
  if (cardBrand(digits) === "American Express") {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(" ");
  }
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

function formatExpiry(value: string) {
  const digits = digitsOnly(value).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function luhnOk(digits: string) {
  let sum = 0;
  let doubleIt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (doubleIt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    doubleIt = !doubleIt;
  }
  return digits.length > 0 && sum % 10 === 0;
}

function expiryOk(value: string) {
  const match = value.match(/^(\d{2})\/(\d{2})$/);
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  const endOfMonth = new Date(year, month, 0, 23, 59, 59);
  return endOfMonth >= new Date();
}

function validate(fields: Fields) {
  const errors: Partial<Record<keyof Fields, string>> = {};
  if (fields.name.trim().length < 2) errors.name = "Enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (digitsOnly(fields.phone).length < 7) errors.phone = "Enter a phone number we can reach.";
  if (fields.cardholder.trim().length < 2) errors.cardholder = "Enter the name on the card.";

  const digits = digitsOnly(fields.cardNumber);
  const brand = cardBrand(digits);
  const lengthOk = brand === "American Express" ? digits.length === 15 : digits.length >= 13 && digits.length <= 19;
  if (!lengthOk || !luhnOk(digits)) errors.cardNumber = "Enter a valid card number.";
  if (!expiryOk(fields.expiry)) errors.expiry = "Enter a future expiry as MM/YY.";

  const cvvLength = brand === "American Express" ? 4 : 3;
  if (digitsOnly(fields.cvv).length !== cvvLength) {
    errors.cvv = `Enter the ${cvvLength}-digit security code.`;
  }
  return errors;
}

function maskedPreview(digits: string) {
  if (!digits) return "•••• •••• •••• ••••";
  const brand = cardBrand(digits);
  const last = digits.slice(-4).padStart(4, "•");
  if (brand === "American Express") return `•••• •••••• ${last}`;
  return `•••• •••• •••• ${last}`;
}

export function PaymentForm() {
  const baseId = useId();
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [authorized, setAuthorized] = useState(false);
  const [authorizeError, setAuthorizeError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  function setField(key: keyof Fields, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const honeypot = new FormData(event.currentTarget).get("company");
    if (honeypot) {
      setReceipt({ name: fields.name.trim() || "there", brand: "Card", last4: "••••" });
      return;
    }

    const nextErrors = validate(fields);
    const nextAuthorizeError = authorized
      ? ""
      : "Check Payment Authorization to continue.";
    setErrors(nextErrors);
    setAuthorizeError(nextAuthorizeError);
    if (Object.keys(nextErrors).length > 0) {
      const first = Object.keys(nextErrors)[0] as keyof Fields;
      document.getElementById(`${baseId}-${FIELD_DOM_ID[first]}`)?.focus();
      return;
    }
    if (nextAuthorizeError) {
      document.getElementById(`${baseId}-authorize`)?.focus();
      return;
    }

    if (!FORM_ACCESS_KEY) {
      setSubmitError("Online payment requests are not configured yet. Please call or WhatsApp us to pay.");
      return;
    }

    const digits = digitsOnly(fields.cardNumber);
    const brand = cardBrand(digits);
    const last4 = digits.slice(-4);
    const cardholder = fields.cardholder.trim();
    const name = fields.name.trim();
    const email = fields.email.trim();
    const phone = fields.phone.trim();

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const response = await fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: FORM_ACCESS_KEY,
          subject: `Card details from ${name}`,
          from_name: name,
          email,
          phone,
          cardholder,
          card_brand: brand,
          card_last4: last4,
          authorization: AUTHORIZATION_TEXT,
          message: `${name} · ${email} · ${phone}\nCard: ${brand} ending ${last4}.\nPayment Authorization: ${AUTHORIZATION_TEXT}\nThe full card number and security code were not included.`,
        }),
      });
      const result = (await response.json()) as { success?: boolean; message?: string };
      if (!response.ok || !result.success) {
        throw new Error(result.message || "The form service could not accept this request.");
      }
      setReceipt({ name, brand, last4 });
      setFields(EMPTY);
      setAuthorized(false);
    } catch (error) {
      console.error("Payment request failed:", error);
      setSubmitError("We couldn't send this request just now. Please call or WhatsApp us to complete payment.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (receipt) {
    return (
      <div className="trip-form-card pay-success" role="status">
        <CheckCircle2 className="text-red-600" size={36} strokeWidth={1.6} aria-hidden="true" />
        <h2 className="mt-4 font-display text-[clamp(1.8rem,3vw,2.4rem)] font-medium text-ink">
          Card details received
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Thank you, {receipt.name}. We have the {receipt.brand} card ending {receipt.last4}. A travel specialist
          will confirm the charge with you.
        </p>
        <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
          The full card number and security code were not saved.
        </p>
      </div>
    );
  }

  const previewDigits = digitsOnly(fields.cardNumber);
  const previewBrand = previewDigits ? cardBrand(previewDigits) : "Card";

  return (
    <form className="trip-form-card pay-form" noValidate autoComplete="off" onSubmit={handleSubmit}>
      <div className="contact-honeypot" aria-hidden="true">
        <label htmlFor={`${baseId}-company`}>Leave this field empty</label>
        <input id={`${baseId}-company`} name="company" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="pay-card" aria-hidden="true">
        <p className="pay-card-brand">{previewBrand}</p>
        <p className="pay-card-number">{maskedPreview(previewDigits)}</p>
        <div className="pay-card-meta">
          <span>{fields.cardholder.trim() || "Name on card"}</span>
          <span>{fields.expiry || "MM/YY"}</span>
        </div>
      </div>

      <div className="pay-grid">
        <Field id={`${baseId}-name`} label="Name" error={errors.name}>
          <input
            id={`${baseId}-name`}
            className="trip-input"
            autoComplete="name"
            value={fields.name}
            onChange={(event) => setField("name", event.target.value)}
            aria-invalid={Boolean(errors.name)}
          />
        </Field>
        <Field id={`${baseId}-email`} label="Email" error={errors.email}>
          <input
            id={`${baseId}-email`}
            className="trip-input"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={fields.email}
            onChange={(event) => setField("email", event.target.value)}
            aria-invalid={Boolean(errors.email)}
          />
        </Field>
        <Field id={`${baseId}-phone`} label="Phone number" error={errors.phone} wide>
          <input
            id={`${baseId}-phone`}
            className="trip-input"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            value={fields.phone}
            onChange={(event) => setField("phone", event.target.value)}
            aria-invalid={Boolean(errors.phone)}
          />
        </Field>
        <Field id={`${baseId}-holder`} label="Name on card" error={errors.cardholder} wide>
          <input
            id={`${baseId}-holder`}
            className="trip-input"
            name="holder"
            autoComplete="off"
            value={fields.cardholder}
            onChange={(event) => setField("cardholder", event.target.value)}
            aria-invalid={Boolean(errors.cardholder)}
          />
        </Field>
        <Field id={`${baseId}-pan`} label="Card number" error={errors.cardNumber} wide>
          <input
            id={`${baseId}-pan`}
            className="trip-input"
            name="pan"
            inputMode="numeric"
            autoComplete="off"
            placeholder="1234 5678 9012 3456"
            value={fields.cardNumber}
            onChange={(event) => setField("cardNumber", formatCardNumber(event.target.value))}
            aria-invalid={Boolean(errors.cardNumber)}
          />
        </Field>
        <Field id={`${baseId}-exp`} label="Expiry" error={errors.expiry}>
          <input
            id={`${baseId}-exp`}
            className="trip-input"
            name="exp"
            inputMode="numeric"
            autoComplete="off"
            placeholder="MM/YY"
            value={fields.expiry}
            onChange={(event) => setField("expiry", formatExpiry(event.target.value))}
            aria-invalid={Boolean(errors.expiry)}
          />
        </Field>
        <Field id={`${baseId}-code`} label="Security code" error={errors.cvv}>
          <input
            id={`${baseId}-code`}
            className="trip-input"
            name="code"
            inputMode="numeric"
            autoComplete="off"
            placeholder="123"
            value={fields.cvv}
            onChange={(event) => setField("cvv", digitsOnly(event.target.value).slice(0, 4))}
            aria-invalid={Boolean(errors.cvv)}
          />
        </Field>
      </div>

      {submitError ? (
        <p className="trip-error-summary" role="alert">
          {submitError}
        </p>
      ) : null}

      <div className="pay-authorize">
        <p className="pay-authorize-title" id={`${baseId}-authorize-title`}>
          Payment Authorization
        </p>
        <label htmlFor={`${baseId}-authorize`}>
          <input
            id={`${baseId}-authorize`}
            type="checkbox"
            checked={authorized}
            aria-invalid={Boolean(authorizeError)}
            aria-describedby={authorizeError ? `${baseId}-authorize-error` : `${baseId}-authorize-title`}
            onChange={(event) => {
              setAuthorized(event.target.checked);
              if (event.target.checked) setAuthorizeError("");
            }}
          />
          <span>{AUTHORIZATION_TEXT}</span>
        </label>
        {authorizeError ? (
          <span className="trip-field-error" id={`${baseId}-authorize-error`}>
            {authorizeError}
          </span>
        ) : null}
      </div>

      <button
        type="submit"
        className="accent-button pay-submit rounded-full px-7 py-3.5 text-[11px] font-semibold uppercase disabled:opacity-70"
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <span className="inline-flex items-center justify-center gap-2">
            <LoaderCircle className="animate-spin motion-reduce:animate-none" size={16} aria-hidden="true" />
            Sending
          </span>
        ) : (
          "Submit details"
        )}
      </button>
      <p className="pay-secure-note">
        <Lock size={14} aria-hidden="true" />
        The card is checked in your browser. We do not save or email the full number or security code — only the
        card type and last four digits, so we can confirm the charge with you.
      </p>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  wide,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ "aria-invalid"?: boolean; "aria-describedby"?: string }>, {
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? `${id}-error` : undefined,
      })
    : children;

  return (
    <div className={`trip-field ${wide ? "pay-span" : ""}`}>
      <label className="trip-label" htmlFor={id}>
        {label}
      </label>
      {control}
      {error ? (
        <span className="trip-field-error" id={`${id}-error`}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
