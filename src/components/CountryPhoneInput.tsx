import React, { useEffect, useMemo, useRef, useState } from "react";
import * as flagIcons from "country-flag-icons/react/3x2";
import { ChevronDown, Search } from "lucide-react";
import { callingCode, phoneCountries, type CountryCode } from "../../shared/phone";

const flags = flagIcons as unknown as Record<string, React.ComponentType<React.SVGProps<SVGSVGElement>>>;
const names = new Intl.DisplayNames(["en"], { type: "region" });
const countries = phoneCountries.map((code) => ({
  code,
  name: names.of(code) || code,
  dial: callingCode(code),
})).sort((a, b) => a.name.localeCompare(b.name));

export function CountryPhoneInput({ country, onCountry, value, onChange }: {
  country: CountryCode;
  onCountry: (country: CountryCode) => void;
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const selected = countries.find((c) => c.code === country)!;
  const Flag = flags[country];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return countries.filter((c) => (c.name + " " + c.code + " +" + c.dial).toLowerCase().includes(q));
  }, [search]);
  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const outside = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, open, search]);
  const choose = (code: CountryCode) => {
    onCountry(code);
    setOpen(false);
    setSearch("");
    toggle.current?.focus();
  };
  return (
    <div className="country-phone" ref={root}>
      <div className="account-phone">
        <button ref={toggle} type="button" className="country-toggle" aria-expanded={open}
          aria-label={`Country code, ${selected.name} +${selected.dial}`}
          onClick={() => { setOpen(!open); setSearch(""); setActive(0); }}>
          {Flag && <Flag aria-hidden="true" />} <span>+{selected.dial}</span> <ChevronDown aria-hidden="true" />
        </button>
        <input id="customer-mobile" aria-label="Mobile number" type="tel" inputMode="tel"
          autoComplete="tel-national" value={value}
          onChange={(e) => onChange(e.target.value)} placeholder="Your mobile number" />
      </div>
      {open && <div className="country-menu">
        <div className="country-search"><Search aria-hidden="true" />
          <input ref={searchRef} value={search} placeholder="Search country or code"
            aria-label="Search country or code" role="combobox" aria-expanded="true"
            aria-controls="country-options" aria-autocomplete="list"
            aria-activedescendant={filtered[active] ? "country-option-" + filtered[active].code : undefined}
            onChange={(e) => { setSearch(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); toggle.current?.focus(); }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(0, Math.min(filtered.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
              }
              if (e.key === "Enter" && filtered[active]) { e.preventDefault(); choose(filtered[active].code); }
            }} />
        </div>
        <div className="country-options" id="country-options" ref={list} role="listbox" aria-label="Countries">
          {filtered.map((c, i) => {
            const Icon = flags[c.code];
            return <div key={c.code} id={"country-option-" + c.code} role="option"
              aria-selected={i === active} className={i === active ? "active" : ""}
              onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(c.code)}>
              {Icon && <Icon aria-hidden="true" />} <span>{c.name}</span><b>+{c.dial}</b>
            </div>;
          })}
          {!filtered.length && <p>No countries found.</p>}
        </div>
      </div>}
    </div>
  );
}
