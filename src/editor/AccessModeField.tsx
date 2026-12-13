import { Globe, Lock } from "lucide-react";
import type { GalleryAccess } from "../drive/url";

const OPTIONS: Array<{ value: GalleryAccess; label: string; icon: typeof Globe; description: string }> = [
  {
    value: "public",
    label: "Public gallery",
    icon: Globe,
    description: "Anyone with the gallery link can view these photos. Your Google Drive folder must be shared with anyone who has the link.",
  },
  {
    value: "private",
    label: "Private gallery",
    icon: Lock,
    description: "Only people who have access to your Google Drive folder can view this gallery. Visitors must connect their Google account.",
  },
];

/** Public / Private choice for a gallery link, with the private setup checklist. */
export function AccessModeField({
  value,
  onChange,
  privateAvailable,
  name = "access-mode",
}: {
  value: GalleryAccess;
  onChange: (value: GalleryAccess) => void;
  /** False when no OAuth client ID is configured for this site. */
  privateAvailable: boolean;
  name?: string;
}) {
  return (
    <fieldset>
      <legend className="sr-only">Who can view the gallery</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((option) => {
          const checked = value === option.value;
          const disabled = option.value === "private" && !privateAvailable;
          const Icon = option.icon;
          return (
            <label
              key={option.value}
              className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-left transition ${
                checked ? "border-stone-900 bg-stone-50 ring-1 ring-stone-900" : "border-stone-200 bg-white hover:border-stone-400"
              } ${disabled ? "cursor-not-allowed opacity-55" : ""}`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(option.value)}
                className="mt-1 accent-stone-900"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <Icon size={14} aria-hidden /> {option.label}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-stone-600">{option.description}</span>
              </span>
            </label>
          );
        })}
      </div>
      {!privateAvailable && (
        <p className="mt-2 text-xs text-stone-500">
          Private galleries are not available on this site: no Google sign-in client is configured (<code>VITE_GOOGLE_OAUTH_CLIENT_ID</code>).
        </p>
      )}
      {value === "private" && privateAvailable && <PrivateChecklist />}
    </fieldset>
  );
}

export function PrivateChecklist() {
  return (
    <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed text-stone-700">
      <p className="font-semibold text-stone-900">Set up the folder in Google Drive</p>
      <ol className="mt-1.5 list-decimal space-y-0.5 pl-5">
        <li>Open the folder in Google Drive.</li>
        <li>Open the Share dialog.</li>
        <li>
          Set <em>General access</em> to <strong>Restricted</strong>.
        </li>
        <li>
          Add the intended recipients as <strong>Viewers</strong>.
        </li>
        <li>Share the generated gallery link.</li>
      </ol>
      <p className="mt-2 text-stone-500">
        Choosing “Private” only changes how the gallery signs in. It does not change the folder's sharing: a folder shared with “Anyone with the
        link” stays visible to anyone with its link.
      </p>
    </div>
  );
}
