import { useState, useRef, useEffect, Fragment } from "react";

// Small accessible autocomplete (combobox): type to filter, arrow keys + Enter or tap to pick.
// The parent owns the text (value / onChange) and passes the already-filtered options:
//   options: [{ key, label, sub?, badge?, group?, other? }]
export default function Combo({ id, value, onChange, options, onPick, placeholder, ariaLabel, invalid, emptyText = "No match" }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef(null);
  const listId = `${id}-list`;

  useEffect(() => { setActive(0); }, [value, open]);

  // keep the highlighted option visible inside the list (without scrolling the whole page)
  useEffect(() => {
    const l = listRef.current; if (!open || !l) return;
    const el = l.querySelector(`[data-i="${active}"]`); if (!el) return;
    if (el.offsetTop < l.scrollTop) l.scrollTop = el.offsetTop - 28;
    else if (el.offsetTop + el.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = el.offsetTop + el.offsetHeight - l.clientHeight;
  }, [active, open]);

  // (highlight follows real mouse movement only, so a resting pointer under the list can't hijack Enter)
  const pick = o => { if (!o) return; onPick(o); setOpen(false); };

  const onKeyDown = e => {
    const n = options.length;
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) setOpen(true); else if (n) setActive(a => (a + 1) % n); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (!open) setOpen(true); else if (n) setActive(a => (a - 1 + n) % n); }
    else if (e.key === "Enter") { if (open && options[active]) { e.preventDefault(); pick(options[active]); } }
    else if (e.key === "Escape") { if (open) { e.preventDefault(); setOpen(false); } }
  };

  return (
    <div className="dp-combo">
      <input
        id={id} type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${id}-o${active}` : undefined}
        aria-label={ariaLabel} aria-invalid={invalid || undefined} className={invalid ? "invalid" : ""}
        autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={placeholder} value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKeyDown}
      />
      {value && (
        <button type="button" className="dp-clear" aria-label="Clear" onMouseDown={e => e.preventDefault()} onClick={() => { onChange(""); setOpen(true); }}>×</button>
      )}
      {open && (
        <ul id={listId} role="listbox" className="dp-list" ref={listRef}>
          {options.length === 0 && <li className="dp-empty" role="presentation">{emptyText}</li>}
          {options.map((o, i) => (
            <Fragment key={o.key}>
              {o.group && o.group !== (options[i - 1] && options[i - 1].group) && <li className="dp-group" role="presentation">{o.group}</li>}
              <li
                id={`${id}-o${i}`} role="option" aria-selected={i === active} data-i={i}
                className={"dp-opt" + (i === active ? " act" : "") + (o.other ? " other" : "")}
                onMouseDown={e => e.preventDefault()} onMouseMove={() => active !== i && setActive(i)} onClick={() => pick(o)}
              >
                <span className="dp-otext"><span className="dp-olabel">{o.label}</span>{o.sub && <small>{o.sub}</small>}</span>
                {o.badge && <em>{o.badge}</em>}
              </li>
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}
