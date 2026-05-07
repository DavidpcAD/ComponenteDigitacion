import * as React from "react";
import { SearchBox } from "./SearchBox";
import type { IItemRecord } from "./SearchBox";

// ─────────────────────────── Tipos públicos ───────────────────────────

export interface ILocationRecord {
  code: string;
  name: string;
}

export interface IJobTaskRecord {
  taskNo: string;
  description: string;
  jobNo: string;
}

export interface IVariantRecord {
  code: string;
  description: string;
  itemNo: string;
}

export interface IDigitacionRow {
  rowId: string;
  locationCode: string;
  locationDescription: string;
  newLocationCode: string;
  jobDescription: string;
  taskNo: string;
  taskDescription: string;
  itemNo: string;
  description: string;
  unitOfMeasureCode: string;
  variantCode: string;
  CantidadStock: number;
  CantidadObra: number;
  CantidadSolicitada: number;
  jobNo: string;
}

export interface IDigitacionFormProps {
  items: IItemRecord[];
  variants: IVariantRecord[];
  locations: ILocationRecord[];
  jobTasks: IJobTaskRecord[];
  stockOrigenIn?: number;
  itemsLoading: boolean;
  placeholderMaterial: string;
  originPrefix: string;
  clearRowsToken?: string;
  onSelectionChanged: (itemNo: string, locationCode: string, variantCode: string) => void;
  onHeaderChanged: (postingDate: string, boletaNo: string) => void;
  onRowsChanged: (json: string) => void;
  onSearchTermChanged?: (term: string) => void;
}

// ─────────────────────────── Estilos estáticos ───────────────────────────

const HDR_STYLE: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "120px 1.5fr 190px 210px 210px 70px",
  alignItems: "center",
  gap: 12,
  background: "#181818",
  color: "#fff",
  borderRadius: 8,
  padding: "10px 16px",
  boxShadow: "0px 4px 4px 0px #000000"
};

const TH_STYLE: React.CSSProperties = {
  fontSize: 18,
  fontWeight: 600,
  textAlign: "left",
  whiteSpace: "nowrap"
};

const ROW_STYLE: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "120px 1.5fr 190px 210px 210px 70px",
  alignItems: "center",
  gap: 12,
  background: "#fff",
  borderRadius: 12,
  padding: "12px 16px",
  boxShadow: "0px 4px 4px 0px #000000",
  marginTop: 12
};

const SEL_STYLE: React.CSSProperties = {
  border: "2px solid #d9d9d9",
  borderRadius: 8,
  padding: "8px 10px",
  fontSize: 14,
  background: "#fff",
  outline: "none",
  minWidth: 110,
  height: 40,
  fontFamily: "Roboto Mono, Consolas, monospace"
};

const BTN_ADD: React.CSSProperties = {
  width: 60,
  height: 60,
  border: "none",
  borderRadius: 12,
  background: "#ADD010",
  color: "#000",
  cursor: "pointer",
  fontWeight: 700,
  fontSize: 28,
  lineHeight: 1,
  boxShadow: "0px 4px 4px 0px #000000"
};

// ─────────────────────────── Componente principal ───────────────────────────

export const DigitacionForm: React.FC<IDigitacionFormProps> = ({
  items, variants, locations, jobTasks,
  stockOrigenIn: stockOrigenProp,
  itemsLoading, placeholderMaterial, originPrefix, clearRowsToken,
  onSelectionChanged,
  onHeaderChanged, onRowsChanged, onSearchTermChanged
}) => {
  const normalizeKey = React.useCallback((value: string): string => value.trim().toUpperCase(), []);

  const [rows,           setRows]           = React.useState<IDigitacionRow[]>([]);
  const [searchResetKey, setSearchResetKey] = React.useState(0);
  const [selOrigin,      setSelOrigin]      = React.useState("");
  const [selDest,        setSelDest]        = React.useState("");
  const [selTask,    setSelTask]    = React.useState("");
  const [selItem,    setSelItem]    = React.useState<IItemRecord | null>(null);
  const [selVariant, setSelVariant] = React.useState("");
  const [qtyToAdd, setQtyToAdd] = React.useState(0);
  const [errorMsg,   setErrorMsg]   = React.useState("");
  const [postingDate, setPostingDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [boletaNo,    setBoletaNo]    = React.useState("");
  const prevClearRowsTokenRef = React.useRef<string | undefined>(undefined);

  const prefix = originPrefix !== "" ? originPrefix : "ALM";

  const stockOrigenIn = stockOrigenProp ?? 0;

  const originLocs = React.useMemo(
    () => locations.filter(l => l.code.startsWith(prefix)),
    [locations, prefix]
  );

  const destLocs = React.useMemo(
    () => locations.filter(l => !l.code.startsWith(prefix)),
    [locations, prefix]
  );

  const filteredTasks = React.useMemo(
    () => jobTasks.filter(t => t.jobNo === selDest && String(t.taskNo).includes(".")),
    [jobTasks, selDest]
  );

  const itemVariants = React.useMemo(
    () => {
      if (!selItem) return [];
      if (variants.length === 0) return [];

      // Detectar si alguna variante trae el número de item (itemNo)
      const anyHasItemNo = variants.some(v => v.itemNo.trim() !== "");

      if (!anyHasItemNo) {
        // Power Apps ya filtró externamente (solo vienen las variantes del item)
        // o los campos itemNo llegaron vacíos: mostrar todas las que llegaron
        return variants;
      }

      // El DataSet trae variantes de todos los items → filtrar internamente
      const itemCode = normalizeKey(selItem.code);
      const itemGuid = normalizeKey(selItem.id);
      return variants.filter(v => {
        const vKey = normalizeKey(v.itemNo);
        return vKey === itemCode || (itemGuid !== "" && vKey === itemGuid);
      });
    },
    [variants, selItem, normalizeKey]
  );

  const needsVariant = itemVariants.length > 0;

  // Ref para onSelectionChanged: evita que el efecto se dispare en cada updateView
  // (Power Apps crea una nueva referencia de función en cada ciclo)
  const onSelectionChangedRef = React.useRef(onSelectionChanged);
  onSelectionChangedRef.current = onSelectionChanged;

  React.useEffect(() => {
    onSelectionChangedRef.current(
      selItem ? selItem.code : "",
      selOrigin,
      selVariant
    );
  }, [selItem, selOrigin, selVariant]);

  const updateRows = (next: IDigitacionRow[]): void => {
    setRows(next);
    onRowsChanged(JSON.stringify(next));
  };

  React.useEffect(() => {
    const defaultOrigin = originLocs.some(l => l.code === "ALM-GRAL")
      ? "ALM-GRAL"
      : (originLocs[0]?.code ?? "");

    if (defaultOrigin === "") return;

    if (selOrigin === "" || !originLocs.some(l => l.code === selOrigin)) {
      setSelOrigin(defaultOrigin);
    }
  }, [originLocs, selOrigin]);

  React.useEffect(() => {
    if (clearRowsToken === undefined) return;
    if (prevClearRowsTokenRef.current === undefined) {
      prevClearRowsTokenRef.current = clearRowsToken;
      return;
    }

    if (clearRowsToken !== prevClearRowsTokenRef.current) {
      setRows([]);
      onRowsChanged("[]");
      setSelDest("");
      setSelTask("");
      setSelItem(null);
      setSelVariant("");
      setErrorMsg("");
      setQtyToAdd(0);
      setSearchResetKey(k => k + 1);
      prevClearRowsTokenRef.current = clearRowsToken;
      return;
    }

    prevClearRowsTokenRef.current = clearRowsToken;
  }, [clearRowsToken]);

  const onHeaderChangedRef = React.useRef(onHeaderChanged);
  onHeaderChangedRef.current = onHeaderChanged;

  React.useEffect(() => {
    const cleanBoleta = boletaNo.trim();
    onHeaderChangedRef.current(postingDate, cleanBoleta);
  }, [postingDate, boletaNo]);

  const applyGlobalDestinationTask = React.useCallback((destCode: string, taskNo: string): void => {
    const dest = destLocs.find(l => l.code === destCode);
    const task = jobTasks.find(t => t.jobNo === destCode && t.taskNo === taskNo);

    updateRows(rows.map(r => ({
      ...r,
      newLocationCode: destCode,
      jobDescription: dest?.name ?? destCode,
      jobNo: destCode,
      taskNo: taskNo,
      taskDescription: task?.description ?? taskNo
    })));
  }, [rows, destLocs, jobTasks]);

  const handleAdd = (): void => {
    if (!selOrigin)                { setErrorMsg("⚠️ Seleccione el almacén de Origen");              return; }
    if (!selItem)                  { setErrorMsg("⚠️ Seleccione un material");                       return; }
    if (needsVariant && !selVariant) { setErrorMsg("⚠️ Este material requiere seleccionar una Variante"); return; }
    if (qtyToAdd <= 0)             { setErrorMsg("⚠️ Ingrese una cantidad mayor a 0");       return; }
    if (stockOrigenIn < qtyToAdd) { setErrorMsg("⚠️ Stock insuficiente en almacén " + selOrigin);      return; }

    const isDuplicate = rows.some(r =>
      r.itemNo        === selItem.code &&
      r.locationCode  === selOrigin    &&
      r.variantCode   === selVariant
    );
    if (isDuplicate) {
      setErrorMsg("⚠️ Este item ya fue agregado para ese origen y variante");
      return;
    }

    const oLoc    = originLocs.find(l => l.code === selOrigin);
    const dLoc    = destLocs.find(l => l.code === selDest);
    const task    = filteredTasks.find(t => t.taskNo === selTask);
    const variant = itemVariants.find(v => v.code === selVariant);

    const newRow: IDigitacionRow = {
      rowId:               String(Date.now()),
      locationCode:        selOrigin,
      locationDescription: oLoc?.name ?? selOrigin,
      newLocationCode:     selDest,
      jobDescription:      dLoc?.name ?? selDest,
      taskNo:              selTask,
      taskDescription:     task?.description ?? selTask,
      itemNo:              selItem.code,
      description:         variant
                             ? variant.description
                             : (selItem.name !== "" ? selItem.name : selItem.code),
      unitOfMeasureCode:   selItem.unit ?? "",
      variantCode:         selVariant,
      CantidadStock:       stockOrigenIn,
      CantidadObra:        stockOrigenIn,
      CantidadSolicitada:  qtyToAdd,
      // jobNo será igual a newLocationCode (destino/obra) para compatibilidad con Power Apps
      jobNo:               selDest
    };

    updateRows([...rows, newRow]);
    setSearchResetKey(k => k + 1);
    setSelItem(null);
    setSelVariant("");
    setQtyToAdd(0);
    setErrorMsg("");
  };

  const handleDelete = (rowId: string): void => {
    updateRows(rows.filter(r => r.rowId !== rowId));
  };

  const handleQtyInput = (rowId: string, val: string): void => {
    const num = parseFloat(val);
    if (!Number.isNaN(num) && num >= 0) {
      updateRows(rows.map(r =>
        r.rowId === rowId ? { ...r, CantidadSolicitada: num } : r
      ));
    }
  };

  return (
    <div style={{
      fontFamily: "Roboto Mono, Consolas, monospace",
      fontSize: 14,
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      background: "#f3f3f3",
      padding: 12,
      boxSizing: "border-box",
      gap: 10
    }}>

      <div style={HDR_STYLE}>
        <div style={TH_STYLE}>Item No</div>
        <div style={TH_STYLE}>Descripcion</div>
        <div style={TH_STYLE}>Stock Origen</div>
        <div style={TH_STYLE}>Cantidad Origen</div>
        <div style={TH_STYLE}>Cantidad Destino</div>
        <div />
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "1.5fr 220px 190px 210px 60px",
        alignItems: "center",
        gap: 10,
        background: "#E2EEAE",
        borderRadius: 12,
        padding: "10px 12px",
        boxShadow: "0px 4px 4px 0px #000000"
      }}>
        <SearchBox
          items={items}
          placeholder={placeholderMaterial}
          maxResults={100}
          loading={itemsLoading}
          resetKey={searchResetKey}
          variantOptions={itemVariants.map(v => ({ code: v.code, description: v.description, itemNo: v.itemNo }))}
          selectedVariantCode={selVariant}
          onVariantSelected={(variantCode) => {
            setSelVariant(variantCode);
            setErrorMsg("");
          }}
          onItemSelected={item => {
            setSelItem(item);
            setSelVariant("");
            setErrorMsg("");
          }}
          onSearchTermChanged={onSearchTermChanged}
        />

        <select
          value={selOrigin}
          onChange={e => { setSelOrigin(e.target.value); setErrorMsg(""); }}
          style={{ ...SEL_STYLE, borderRadius: 32, boxShadow: "0px 4px 4px 0px #000000" }}
        >
          <option value="">Seleccionar origen...</option>
          {originLocs.map(l => (
            <option key={l.code} value={l.code}>{l.code}</option>
          ))}
        </select>

        <div style={{ fontSize: 18, textAlign: "center", color: "#000" }}>
          {stockOrigenIn}
        </div>

        <input
          type="text"
          inputMode="decimal"
          value={qtyToAdd === 0 ? "" : qtyToAdd}
          onChange={e => {
            const val = e.target.value.trim();
            if (val === "") {
              setQtyToAdd(0);
            } else {
              const next = parseFloat(val);
              if (!Number.isNaN(next) && next > 0) {
                setQtyToAdd(next);
              }
            }
          }}
          placeholder="0"
          style={{
            ...SEL_STYLE,
            textAlign: "center",
            color: "#000",
            fontSize: 18,
            borderWidth: 1,
            borderRadius: 8
          }}
        />

        <button type="button" onClick={handleAdd} style={BTN_ADD} title="Agregar material">
          +
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
        {rows.length === 0 && (
          <div style={{
            marginTop: 14,
            color: "#6f6f6f",
            textAlign: "center",
            fontSize: 14
          }}>
            Sin materiales. Agrega un item para comenzar.
          </div>
        )}

        {rows.map(row => (
          <div key={row.rowId} style={ROW_STYLE}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={() => handleDelete(row.rowId)}
                style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, color: "#000" }}
                title="Eliminar"
              >
                🗑
              </button>
              <span>{row.itemNo}</span>
            </div>

            <div>{row.description}</div>

            <div style={{ fontSize: 18 }}>{row.locationCode}</div>

            <div style={{ fontSize: 18 }}>{row.CantidadStock}</div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input
                type="number"
                min={0}
                value={row.CantidadSolicitada}
                onChange={e => handleQtyInput(row.rowId, e.target.value)}
                style={{
                  ...SEL_STYLE,
                  width: 130,
                  textAlign: "right",
                  borderWidth: 1,
                  fontSize: 18,
                  height: 40
                }}
              />
              <div style={{ fontSize: 18 }}>{row.unitOfMeasureCode}</div>
            </div>

            <div />
          </div>
        ))}
      </div>

      {errorMsg !== "" && (
        <div style={{ color: "#b71c1c", fontSize: 13, fontWeight: 600 }}>{errorMsg}</div>
      )}

      <div style={{
        flexShrink: 0,
        background: "#181818",
        borderRadius: 18,
        boxShadow: "0px 4px 4px 0px #000000",
        padding: "10px 12px",
        display: "grid",
        gridTemplateColumns: "200px 200px 1fr 1fr",
        gap: 12,
        alignItems: "end"
      }}>
        <FooterField label="Fecha de Boleta">
          <input
            type="date"
            value={postingDate}
            onChange={e => setPostingDate(e.target.value)}
            style={SEL_STYLE}
          />
        </FooterField>

        <FooterField label="Numero Boleta">
          <input
            type="text"
            value={boletaNo}
            onChange={e => setBoletaNo(e.target.value)}
            placeholder="# Boleta..."
            style={SEL_STYLE}
          />
        </FooterField>

        <FooterField label="Obra destino">
          <select
            value={selDest}
            onChange={e => {
              const nextDest = e.target.value;
              setSelDest(nextDest);
              setSelTask("");
              setErrorMsg("");
              applyGlobalDestinationTask(nextDest, "");
            }}
            style={SEL_STYLE}
          >
            <option value="">Obra destino...</option>
            {destLocs.map(l => (
              <option key={l.code} value={l.code}>{l.code}</option>
            ))}
          </select>
        </FooterField>

        <FooterField label="Actividad obra">
          <select
            value={selTask}
            disabled={!selDest}
            onChange={e => {
              const nextTask = e.target.value;
              setSelTask(nextTask);
              setErrorMsg("");
              applyGlobalDestinationTask(selDest, nextTask);
            }}
            style={SEL_STYLE}
          >
            <option value="">Actividad obra...</option>
            {filteredTasks.map(t => (
              <option key={t.taskNo} value={t.taskNo}>
                {t.description !== "" ? t.description : t.taskNo}
              </option>
            ))}
          </select>
        </FooterField>
      </div>

    </div>
  );
};

// ─────────────────────────── Sub-componente FieldBox ───────────────────────────

interface IFieldBoxProps {
  label: string;
  grow?: boolean;
  children: React.ReactNode;
}

const FooterField: React.FC<IFieldBoxProps> = ({ label, grow, children }) => (
  <div style={{
    display: "flex", flexDirection: "column", gap: 4,
    flex: grow === true ? 1 : undefined,
    minWidth: grow === true ? 180 : undefined
  }}>
    <label style={{ fontSize: 14, color: "#fff", fontWeight: 400 }}>{label}</label>
    {children}
  </div>
);

