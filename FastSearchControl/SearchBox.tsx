import * as React from "react";

export interface IItemRecord {
  id: string;
  code: string;
  name: string;
  unit?: string;
}

export interface ISearchBoxProps {
  items: IItemRecord[];
  placeholder: string;
  maxResults: number;
  loading: boolean;
  resetKey?: number;
  onItemSelected: (item: IItemRecord) => void;
  variantOptions?: { code: string; description: string; itemNo?: string }[];
  selectedVariantCode?: string;
  onVariantSelected?: (variantCode: string) => void;
  onSearchTermChanged?: (term: string) => void;
}

const normalizeText = (value: string): string =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

const rankItem = (item: IItemRecord, query: string): number => {
  if (!query) return 1;

  const code = normalizeText(item.code);
  const name = normalizeText(item.name);
  const q    = normalizeText(query);
  const tokens = q.split(/\s+/).filter(Boolean);

  const allMatch = tokens.every((t) => code.includes(t) || name.includes(t));
  if (!allMatch) return 0;

  let score = 10;
  if (code === q)          score += 120;
  if (name === q)          score += 110;
  if (code.startsWith(q))  score += 80;
  if (name.startsWith(q))  score += 70;
  if (code.includes(q))    score += 50;
  if (name.includes(q))    score += 40;
  score += Math.max(0, 30 - code.length);
  return score;
};

export const SearchBox: React.FC<ISearchBoxProps> = ({
  items,
  placeholder,
  maxResults,
  loading,
  resetKey,
  onItemSelected,
  variantOptions,
  selectedVariantCode,
  onVariantSelected,
  onSearchTermChanged
}) => {
  const [query,       setQuery]       = React.useState("");
  const [open,        setOpen]        = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [selected,    setSelected]    = React.useState<IItemRecord | null>(null);
  const [openUp,      setOpenUp]      = React.useState(false);
  const [menuMaxHeight, setMenuMaxHeight] = React.useState(260);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const justResetRef = React.useRef(false);
  const searchTermTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    if (resetKey !== undefined && resetKey > 0) {
      justResetRef.current = true;
      setQuery("");
      setSelected(null);
      setOpen(false);
      if (onSearchTermChanged) onSearchTermChanged("");
    }
  }, [resetKey]);

  // Emite el término de búsqueda al padre (debounced) para que Power Apps filtre en servidor
  React.useEffect(() => {
    if (selected !== null) return; // item ya seleccionado, no relanzar búsqueda
    if (!onSearchTermChanged) return;
    if (searchTermTimerRef.current) clearTimeout(searchTermTimerRef.current);
    const trimmed = query.trim();
    if (!trimmed) {
      onSearchTermChanged("");
      return;
    }
    searchTermTimerRef.current = setTimeout(() => {
      onSearchTermChanged(trimmed);
    }, 350);
    return () => {
      if (searchTermTimerRef.current) clearTimeout(searchTermTimerRef.current);
    };
  }, [query, selected]);

  const hasVariants = (variantOptions?.length ?? 0) > 0 && selected !== null;

  // Refs para leer valores actualizados dentro de setTimeout (evita closures stale)
  const hasVariantsRef = React.useRef(hasVariants);
  hasVariantsRef.current = hasVariants;
  const selectedVariantCodeRef = React.useRef(selectedVariantCode);
  selectedVariantCodeRef.current = selectedVariantCode;

  // Cuando hay variantes y ninguna está seleccionada, el dropdown se muestra automáticamente
  const showVariantDropdown = hasVariants && !selectedVariantCode && (variantOptions?.length ?? 0) > 0;

  React.useEffect(() => {
    if (justResetRef.current) {
      justResetRef.current = false;
      return;
    }
    if (!selected) return;

    if (!hasVariants) {
      setQuery(selected.code ? `${selected.code} - ${selected.name}` : selected.name);
      return;
    }

    if (selectedVariantCode && variantOptions) {
      const v = variantOptions.find((x) => x.code === selectedVariantCode);
      if (v) {
        setQuery(`${selected.code} - ${selected.name} | ${v.code} - ${v.description}`);
        return;
      }
    }

    setQuery(`${selected.code} - ${selected.name} | Seleccionar variante`);
  }, [selected, hasVariants, selectedVariantCode, variantOptions]);

  const rows = React.useMemo(() => {
    if (!open || !query || hasVariants) return [];
    return items
      .map((item) => ({ item, score: rankItem(item, query) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.item.code.localeCompare(b.item.code))
      .slice(0, Math.max(1, maxResults))
      .map((x) => x.item);
  }, [items, query, maxResults, open, hasVariants]);

  React.useEffect(() => {
    if (activeIndex >= rows.length) setActiveIndex(0);
  }, [rows, activeIndex]);

  React.useEffect(() => {
    if (!open || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const shouldOpenUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const available = shouldOpenUp ? spaceAbove : spaceBelow;
    const computedHeight = Math.max(120, Math.min(260, Math.floor(available - 12)));

    setOpenUp(shouldOpenUp);
    setMenuMaxHeight(computedHeight);
  }, [open, query, rows.length]);

  const confirmSelection = (item: IItemRecord): void => {
    setSelected(item);
    setQuery(item.code ? `${item.code} - ${item.name}` : item.name);
    setOpen(false);
    onItemSelected(item);
  };

  const confirmVariantSelection = (variantCode: string): void => {
    if (!onVariantSelected || !selected) return;
    onVariantSelected(variantCode);
    const selectedVariant = variantOptions?.find((x) => x.code === variantCode);
    if (selectedVariant) {
      setQuery(`${selected.code} - ${selected.name} | ${selectedVariant.code} - ${selectedVariant.description}`);
    }
    setOpen(false);
  };

  const clearSelection = (): void => {
    setSelected(null);
    setQuery("");
    setOpen(false);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (hasVariants) {
      if (e.key === "Escape") {
        setOpen(false);
      }
      return;
    }

    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((p) => Math.min(rows.length - 1, p + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((p) => Math.max(0, p - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < rows.length) {
      e.preventDefault();
      confirmSelection(rows[activeIndex]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const containerStyle: React.CSSProperties = {
    position: "relative",
    width: "100%",
    fontFamily: "Segoe UI, sans-serif",
    fontSize: 13
  };

  const inputWrapStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    border: "2px solid #d9d9d9",
    borderRadius: 8,
    background: "#fff",
    padding: "0 8px",
    minHeight: 40
  };

  const inputStyle: React.CSSProperties = {
    flex: 1,
    border: "none",
    outline: "none",
    padding: "7px 4px",
    fontSize: 14,
    background: "transparent",
    color: "#2f2f2f",
    minWidth: 0
  };

  const dropStyle: React.CSSProperties = {
    position: "absolute",
    top: openUp ? undefined : "calc(100% + 2px)",
    bottom: openUp ? "calc(100% + 2px)" : undefined,
    left: 0,
    right: 0,
    zIndex: 9999,
    background: "#fff",
    border: "1px solid #d0d0d0",
    borderRadius: 4,
    boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
    maxHeight: menuMaxHeight,
    overflowY: "auto"
  };

  return (
    <div ref={containerRef} style={containerStyle}>
      <div
        style={inputWrapStyle}
        onMouseDown={() => {
          if (hasVariants) {
            setOpen(true);
          }
        }}
      >
        <span style={{ color: "#999", fontSize: 13, marginRight: 4 }}>&#128269;</span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder={loading ? "Cargando items..." : placeholder}
          disabled={loading}
          readOnly={hasVariants}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
            if (selected) setSelected(null);
          }}
          onFocus={() => { if (query || hasVariants) setOpen(true); }}
          onBlur={() => {
            setTimeout(() => {
              // Si hay variantes pendientes de seleccionar, no cerrar el dropdown
              if (hasVariantsRef.current && !selectedVariantCodeRef.current) return;
              setOpen(false);
            }, 150);
          }}
          onKeyDown={onKeyDown}
          style={inputStyle}
        />
        {selected && (
          <button
            type="button"
            onClick={clearSelection}
            style={{
              border: "none", background: "none", cursor: "pointer",
              color: "#999", fontSize: 16, padding: "0 2px", lineHeight: 1
            }}
            title="Limpiar"
          >
            &#x2715;
          </button>
        )}
        {loading && (
          <span style={{ fontSize: 11, color: "#999", whiteSpace: "nowrap" }}>cargando...</span>
        )}
      </div>

      {(open || showVariantDropdown) && hasVariants && (variantOptions?.length ?? 0) > 0 && (
        <div style={dropStyle}>
          {(() => {
            const rendered = (variantOptions ?? []).map((variant, idx) => {
              const displayCode = (variant.code !== "" ? variant.code : (variant.description !== "" ? variant.description : (variant.itemNo ?? ""))).trim();
              if (displayCode === "") return null;
              const variantKey = variant.code !== "" ? variant.code : displayCode;
              const displayDesc = (variant.description ?? "").trim();
              const labelMain = displayDesc !== "" ? displayDesc : displayCode;
              const labelBadge = displayDesc !== "" && variant.code !== "" ? variant.code : null;
              return (
                <div
                  key={`${displayCode}-${idx}`}
                  onMouseDown={(e) => { e.preventDefault(); confirmVariantSelection(variantKey); }}
                  style={{
                    padding: "8px 12px",
                    borderBottom: "1px solid #f0f0f0",
                    cursor: "pointer",
                    background: variantKey === selectedVariantCode ? "#eef4ff" : "#fff",
                    display: "flex",
                    alignItems: "center",
                    gap: 8
                  }}
                >
                  {labelBadge !== null && (
                    <span style={{
                      fontWeight: 700, color: "#fff", background: "#1d3557",
                      borderRadius: 4, padding: "1px 6px", fontSize: 11, whiteSpace: "nowrap"
                    }}>
                      {labelBadge}
                    </span>
                  )}
                  <span style={{ color: "#2f2f2f" }}>{labelMain}</span>
                </div>
              );
            });
            const hasVisible = rendered.some(r => r !== null);
            if (!hasVisible) {
              return (
                <div style={{ padding: "10px", color: "#888", fontSize: 12 }}>
                  Sin variantes ({variantOptions?.length ?? 0} registros, sin codigo visible)
                </div>
              );
            }
            return rendered;
          })()}
        </div>
      )}

      {open && rows.length > 0 && !hasVariants && (
        <div style={dropStyle}>
          {rows.map((row, i) => (
            <div
              key={row.id}
              onMouseDown={() => confirmSelection(row)}
              style={{
                padding: "8px 10px",
                borderBottom: "1px solid #f0f0f0",
                cursor: "pointer",
                background: i === activeIndex ? "#eef4ff" : "#fff"
              }}
              onMouseEnter={() => setActiveIndex(i)}
            >
              <span style={{ fontWeight: 600, color: "#1d3557", marginRight: 8 }}>
                {row.code}
              </span>
              <span style={{ color: "#2f2f2f" }}>{row.name}</span>
              {row.unit && (
                <span style={{ color: "#888", marginLeft: 8, fontSize: 11 }}>
                  [{row.unit}]
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {open && !loading && query.length > 0 && rows.length === 0 && !hasVariants && (
        <div style={{ ...dropStyle, padding: "10px", color: "#888", fontSize: 12 }}>
          Sin resultados para &quot;{query}&quot;
        </div>
      )}
    </div>
  );
};
