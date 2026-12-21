"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

export function CopyLink({ url, label = "Salin tautan" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const area = document.createElement("textarea");
        area.value = url;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button type="button" onClick={copy} className="btn btn-paper" aria-live="polite">
      {copied ? (
        <Check className="h-4 w-4" strokeWidth={3} />
      ) : (
        <Link2 className="h-4 w-4" strokeWidth={2.8} />
      )}
      {copied ? "Tautan disalin" : label}
    </button>
  );
}
