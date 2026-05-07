import { IInputs, IOutputs } from "./generated/ManifestTypes";
import {
    DigitacionForm,
    IDigitacionFormProps,
    ILocationRecord,
    IJobTaskRecord,
    IVariantRecord
} from "./DigitacionForm";
import type { IItemRecord } from "./SearchBox";
import * as React from "react";
import * as ReactDOM from "react-dom";

export class FastSearchControl implements ComponentFramework.StandardControl<IInputs, IOutputs> {
    private notifyOutputChanged: () => void;
    private container: HTMLDivElement;
    private itemsJson = "[]";
    private postingDateOut = "";
    private boletaNoOut = "";
    private documentNoOut = "";
    private selectedItemNoOut = "";
    private selectedLocationCodeOut = "";
    private selectedVariantCodeOut = "";
    private searchTermOut = "";

    constructor() { /* empty */ }

    public init(
        context: ComponentFramework.Context<IInputs>,
        notifyOutputChanged: () => void,
        _state: ComponentFramework.Dictionary,
        container: HTMLDivElement
    ): void {
        void context;
        this.notifyOutputChanged = notifyOutputChanged;
        this.container = container;
        this.container.style.width = "100%";
        this.container.style.height = "100%";
    }

    private safeString(value: unknown): string {
        if (value === null || value === undefined) return "";
        if (typeof value === "string") return value;
        if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return `${value}`;
        return "";
    }

    private extractText(value: unknown): string {
        const direct = this.safeString(value).trim();
        if (direct !== "") return direct;
        if (value && typeof value === "object") {
            const obj = value as Record<string, unknown>;
            const preferredKeys = ["value","Value","code","Code","description","Description","displayName","DisplayName","name","Name","id","Id"];
            for (const key of preferredKeys) {
                const nested = this.safeString(obj[key]).trim();
                if (nested !== "") return nested;
            }
        }
        return "";
    }

    private parseDatasetRows(dataset: ComponentFramework.PropertyTypes.DataSet | undefined): unknown[] {
        if (!dataset?.records) return [];
        const recordIds = dataset.sortedRecordIds ?? [];
        if (recordIds.length === 0) return [];
        const datasetColumns = (dataset.columns ?? []).map((c) => c.name).filter((name) => name !== "");
        const knownColumns = ["id","no","code","itemNo","itemId","itemNumber","number","description","displayName","name","unit","unitOfMeasureCode","baseUnitOfMeasureCode","variantCode","variantDescription","locationCode","availableQuantity","taskNo","jobTaskNo","jobNo"];
        const columnNames = Array.from(new Set([...datasetColumns, ...knownColumns]));
        return recordIds
            .map((id) => dataset.records[id])
            .filter((record): record is ComponentFramework.PropertyHelper.DataSetApi.EntityRecord => !!record)
            .map((record) => {
                const row: Record<string, unknown> = { __recordId: record.getRecordId() };
                for (const col of columnNames) {
                    const val = record.getValue(col);
                    row[col] = val ?? record.getFormattedValue(col);
                }
                return row;
            });
    }

    public updateView(context: ComponentFramework.Context<IInputs>): void {
        const p = context.parameters;

        const itemsLoading = p.itemsDataset?.loading ?? false;
        const rawItems = this.parseDatasetRows(p.itemsDataset);
        const rawLocations = this.parseDatasetRows(p.locationsDataset);
        const rawJobTasks = this.parseDatasetRows(p.jobTasksDataset);

        if (!itemsLoading && p.itemsDataset?.paging?.hasNextPage) {
            p.itemsDataset.paging.loadNextPage();
        }
        if (!(p.locationsDataset?.loading) && p.locationsDataset?.paging?.hasNextPage) {
            p.locationsDataset.paging.loadNextPage();
        }
        if (!(p.jobTasksDataset?.loading) && p.jobTasksDataset?.paging?.hasNextPage) {
            p.jobTasksDataset.paging.loadNextPage();
        }

        const codeFieldName = this.safeString(p.codeField?.raw).trim() || "number";
        const nameFieldName = this.safeString(p.nameField?.raw).trim() || "displayName";

        const items: IItemRecord[] = rawItems.map((row, idx) => {
            const obj = (row ?? {}) as Record<string, unknown>;
            const code = this.extractText(obj[codeFieldName] ?? obj.no ?? obj.No ?? obj.code ?? obj.Code ?? obj.itemNo ?? obj.number);
            const name = this.extractText(obj[nameFieldName] ?? obj.description ?? obj.Description ?? obj.displayName ?? obj.DisplayName ?? obj.name ?? obj.Name);
            const recordGuid = this.safeString(obj.__recordId);
            return {
                id: recordGuid || this.safeString(code !== "" ? code : idx),
                code,
                name,
                unit: this.safeString(obj.baseUnitOfMeasureCode ?? obj.unit ?? obj.unitOfMeasureCode)
            };
        });

        // Variantes via CSV: Power Apps usa Concat() para armar "code|desc|itemNo;..."
        let variants: IVariantRecord[] = [];
        const rawCsv = this.safeString(p.variantsCsv?.raw).trim();
        if (rawCsv !== "") {
            variants = rawCsv
                .split(";")
                .filter((e) => e.trim() !== "")
                .map((entry) => {
                    const parts = entry.split("|");
                    return {
                        code:        (parts[0] ?? "").trim(),
                        description: (parts[1] ?? "").trim(),
                        itemNo:      (parts[2] ?? "").trim()
                    };
                })
                .filter((v) => v.code !== "" || v.description !== "");
        }

        const locations: ILocationRecord[] = rawLocations.map((row) => {
            const obj = (row ?? {}) as Record<string, unknown>;
            return {
                code: this.safeString(obj.code ?? obj.locationCode),
                name: this.safeString(obj.displayName ?? obj.name ?? obj.description)
            };
        });

        const jobTasks: IJobTaskRecord[] = rawJobTasks.map((row) => {
            const obj = (row ?? {}) as Record<string, unknown>;
            return {
                taskNo:      this.safeString(obj.taskNo ?? obj.jobTaskNo),
                description: this.safeString(obj.description ?? obj.name),
                jobNo:       this.safeString(obj.jobNo)
            };
        });

        const rawStockOrigen = p.stockOrigenIn?.raw;
        const stockOrigenIn = (typeof rawStockOrigen === "number" && Number.isFinite(rawStockOrigen))
            ? rawStockOrigen
            : undefined;

        const props: IDigitacionFormProps = {
            items,
            variants,
            locations,
            jobTasks,
            stockOrigenIn,
            itemsLoading,
            placeholderMaterial: p.placeholderMaterial.raw ?? "Buscar material por codigo o nombre...",
            originPrefix:        p.originPrefix.raw ?? "ALM",
            clearRowsToken:      p.clearRowsToken.raw ?? "",
            onSelectionChanged: (itemNo: string, locationCode: string, variantCode: string) => {
                this.selectedItemNoOut = itemNo;
                this.selectedLocationCodeOut = locationCode;
                this.selectedVariantCodeOut = variantCode;
                this.notifyOutputChanged();
            },
            onHeaderChanged: (postingDate: string, boletaNo: string) => {
                this.postingDateOut = postingDate;
                this.boletaNoOut = boletaNo;
                this.documentNoOut = boletaNo !== "" ? `BD-${boletaNo}` : "";
                this.notifyOutputChanged();
            },
            onRowsChanged: (json: string) => {
                this.itemsJson = json;
                this.notifyOutputChanged();
            },
            onSearchTermChanged: (term: string) => {
                this.searchTermOut = term;
                this.notifyOutputChanged();
            }
        };

        ReactDOM.render(React.createElement(DigitacionForm, props), this.container);
    }

    public getOutputs(): IOutputs {
        return {
            itemsJson:                this.itemsJson,
            postingDateOut:           this.postingDateOut,
            boletaNoOut:              this.boletaNoOut,
            documentNoOut:            this.documentNoOut,
            selectedItemNoOut:        this.selectedItemNoOut,
            selectedLocationCodeOut:  this.selectedLocationCodeOut,
            selectedVariantCodeOut:   this.selectedVariantCodeOut,
            searchTermOut:            this.searchTermOut
        };
    }

    public destroy(): void {
        if (this.container) {
            ReactDOM.unmountComponentAtNode(this.container);
        }
    }
}
