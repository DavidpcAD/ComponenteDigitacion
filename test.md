Set(varLoading, true);
Set(varContinuarEntrega, true);
Set(varProcesoExitoso, false);

Clear(colTransferResult);
Clear(colTransferErrors);
Clear(colPosteo);
Clear(colConsumoErrores);

// ============================================
// 1) LEER DETALLE DESDE EL COMPONENTE (itemsJson)
// ============================================
ClearCollect(
    colDigitacionDetFinal,
    ForAll(
        Table(ParseJSON(FastSearchControl1.itemsJson)) As r,
        {
            rowId: Text(r.Value.rowId),
            itemNo: Text(r.Value.itemNo),
            locationCode: Text(r.Value.locationCode),
            newLocationCode: Text(r.Value.newLocationCode),
            jobNo: Coalesce(Text(r.Value.jobNo), Text(r.Value.newLocationCode)),
            taskNo: Text(r.Value.taskNo),
            description: Text(r.Value.description),
            variantCode: Text(r.Value.variantCode),
            unitOfMeasureCode: Text(r.Value.unitOfMeasureCode),
            CantidadSolicitada: Value(Text(r.Value.CantidadSolicitada))
        }
    )
);

// ============================================
// 2) LEER ENCABEZADO DESDE EL COMPONENTE
// ============================================
Set(
    varPostingDate,
    Coalesce(
        FastSearchControl1.postingDateOut,
        Text(Today(), "yyyy-mm-dd", "en-US")
    )
);
Set(varPostingDateISO, Text(DateValue(varPostingDate), "yyyy-mm-dd", "en-US"));

Set(varBoletaRaw, Trim(Coalesce(FastSearchControl1.boletaNoOut, "")));
Set(
    varBoletaNo,
    If(
        IsBlank(varBoletaRaw),
        "",
        If(StartsWith(Upper(varBoletaRaw), "BD-"), Upper(varBoletaRaw), "BD-" & varBoletaRaw)
    )
);
Set(_NewDocNo, varBoletaNo);

Set(_movsPositivos, Filter(colDigitacionDetFinal, CantidadSolicitada > 0));
Set(_primerMov, If(IsEmpty(_movsPositivos), Blank(), First(_movsPositivos)));

// ============================================
// 0) VALIDACIONES
// ============================================
If(
    IsBlank(varPostingDateISO),
    Notify("Seleccione una fecha de registro", NotificationType.Warning, 4000);
    Set(varContinuarEntrega, false)
);

If(
    varContinuarEntrega,
    If(
        IsBlank(varBoletaNo),
        Notify("Ingrese el numero de boleta", NotificationType.Warning, 4000);
        Set(varContinuarEntrega, false)
    )
);

If(
    varContinuarEntrega,
    If(
        IsEmpty(_movsPositivos),
        Notify("No hay materiales con cantidad mayor a 0", NotificationType.Warning, 4000);
        Set(varContinuarEntrega, false)
    )
);

If(
    varContinuarEntrega,
    If(
        IsBlank(_primerMov.jobNo) || IsBlank(_primerMov.taskNo),
        Notify("Seleccione Obra destino y Actividad obra antes de registrar", NotificationType.Warning, 4000);
        Set(varContinuarEntrega, false)
    )
);

// ============================================
// 2) TRANSFERENCIA - UNA LLAMADA POR LINEA
// ============================================
If(
    varContinuarEntrega,

    ForAll(
        _movsPositivos As mov,
        With(
            {
                _safeDesc:
                    Substitute(
                        Substitute(
                            Substitute(
                                Substitute(
                                    Substitute(mov.description, Char(34), "'"),
                                    Char(92), "/"
                                ),
                                Char(13), ""
                            ),
                            Char(10), ""
                        ),
                        Char(9), " "
                    )
            },
            With(
                {
                    _res: IfError(
                        Patch(
                            'itemTransferBulks (adelante/construction/v1.0)',
                            First('itemTransferBulks (adelante/construction/v1.0)'),
                            {
                                transfersJSON: "[{" &
                                    Char(34) & "itemNo" & Char(34) & ":" & Char(34) & mov.itemNo & Char(34) & "," &
                                    Char(34) & "locationCode" & Char(34) & ":" & Char(34) & mov.locationCode & Char(34) & "," &
                                    Char(34) & "newLocationCode" & Char(34) & ":" & Char(34) & mov.newLocationCode & Char(34) & "," &
                                    Char(34) & "quantity" & Char(34) & ":" & Text(mov.CantidadSolicitada, "[$-en-US]0.############") & "," &
                                    Char(34) & "documentNo" & Char(34) & ":" & Char(34) & _NewDocNo & Char(34) & "," &
                                    Char(34) & "postingDate" & Char(34) & ":" & Char(34) & varPostingDateISO & Char(34) & "," &
                                    Char(34) & "description" & Char(34) & ":" & Char(34) & _safeDesc & Char(34) & "," &
                                    Char(34) & "variantCode" & Char(34) & ":" & Char(34) & If(IsBlank(mov.variantCode), "", mov.variantCode) & Char(34) & "," &
                                    Char(34) & "newJobNo" & Char(34) & ":" & Char(34) & mov.jobNo & Char(34) & "," &
                                    Char(34) & "newJobTaskNo" & Char(34) & ":" & Char(34) & Text(mov.taskNo) & Char(34) &
                                "}]",
                                ejecutar: true
                            }
                        ),
                        Blank()
                    )
                },
                If(
                    IsBlank(_res) Or Not(StartsWith(Coalesce(_res.resultado, ""), "✅")),
                    Collect(
                        colTransferErrors,
                        {
                            rowId: mov.rowId,
                            itemNo: mov.itemNo,
                            variantCode: mov.variantCode,
                            errorMessage: Coalesce(_res.resultado, "Sin respuesta")
                        }
                    ),
                    If(
                        IsBlank(_res.jsonResults),
                        Collect(
                            colTransferErrors,
                            {
                                rowId: mov.rowId,
                                itemNo: mov.itemNo,
                                variantCode: mov.variantCode,
                                errorMessage: "Respuesta sin jsonResults"
                            }
                        ),
                        ForAll(
                            Table(ParseJSON(_res.jsonResults)) As row,
                            Collect(
                                colTransferResult,
                                {
                                    rowIdMov: mov.rowId,
                                    ok: Boolean(row.Value.ok),
                                    itemNo: Text(row.Value.itemNo),
                                    documentNo: Text(row.Value.documentNo),
                                    quantity: Value(Text(row.Value.quantity)),
                                    postingDate: Text(row.Value.postingDate),
                                    sourceLocationCode: Text(row.Value.source.locationCode),
                                    sourceTaskNo: Text(row.Value.source.taskNo),
                                    destinationLocationCode: Text(row.Value.destination.locationCode),
                                    destinationJobNo: Text(row.Value.destination.jobNo),
                                    destinationJobTaskNo: Text(row.Value.destination.jobTaskNo),
                                    entryNoALM: Value(Text(row.Value.destination.entryNoALM)),
                                    message: Text(row.Value.message)
                                }
                            )
                        )
                    )
                )
            )
        )
    );

    If(
        CountRows(colTransferErrors) > 0,
        Notify(
            CountRows(colTransferErrors) & " item(s) fallaron en transferencia",
            NotificationType.Warning,
            8000
        )
    );

    If(
        CountRows(colTransferResult) = 0,
        Notify("Ninguna transferencia fue exitosa", NotificationType.Error, 6000);
        Set(varContinuarEntrega, false),
        Notify(
            CountRows(colTransferResult) & " transferencias registradas correctamente",
            NotificationType.Success,
            2500
        )
    )
);

// ============================================
// 2.1) CREAR ENCABEZADO EN BoletaSalida
// ============================================
If(
    varContinuarEntrega,
    Set(
        _nuevaBoleta,
        Patch(
            BoletaSalida,
            Defaults(BoletaSalida),
            {
                DetBSalida: _NewDocNo,
                IDObraBC: _primerMov.jobNo,
                IDEstado: 52,
                TgEntregado: false,
                TgAprobado: false,
                TgCompletado: false,
                TgTraslado: true,
                Creadopor: 1,
                FechaCreacion: Now(),
                FechaBodega: Now(),
                TgBodega: true,
                TaskNo: Text(_primerMov.taskNo),
                Notas: "Transferencia registrada desde ALM-GRAL a OBRA por digitacion"
            }
        )
    );

    If(
        IsBlank(_nuevaBoleta) Or IsBlank(_nuevaBoleta.IDBoletaSalida),
        Notify("Error al crear BoletaSalida", NotificationType.Error, 4000);
        Set(varContinuarEntrega, false)
    )
);

// ============================================
// 2.2) GUARDAR DETALLE EN BoletaSalidaDET
// ============================================
If(
    varContinuarEntrega,
    ForAll(
        Filter(colTransferResult, ok = true And entryNoALM > 0) As tr,
        With(
            {
                _movBase: LookUp(
                    colDigitacionDetFinal,
                    rowId = tr.rowIdMov
                )
            },
            Patch(
                BoletaSalidaDET,
                Defaults(BoletaSalidaDET),
                {
                    IDBoletaSalida: _nuevaBoleta.IDBoletaSalida,
                    IDObraBC: _movBase.jobNo,
                    IDInsumoBC: tr.itemNo,
                    IDInsumoVS: Blank(),
                    IDInsumoAD: Blank(),
                    Descripcion: _movBase.description,
                    CantidadEntregada: _movBase.CantidadSolicitada,
                    CantidadTraslado: _movBase.CantidadSolicitada,
                    CantidadDisponible: Blank(),
                    IDEstDET: 13,
                    TgEntregado: true,
                    Entregadopor: 1,
                    FechaEntregado: Now(),
                    TgCompletadoDET: false,
                    TgTraslado: true,
                    Creadopor: 1,
                    FechaCreacion: Now(),
                    itemNo: tr.itemNo,
                    variantCode: _movBase.variantCode,
                    locationCode: tr.sourceLocationCode,
                    newLocationCode: tr.destinationLocationCode,
                    quantity: _movBase.CantidadSolicitada,
                    unitOfMeasureCode: _movBase.unitOfMeasureCode,
                    postingDate: DateValue(varPostingDateISO),
                    documentNo: _NewDocNo,
                    entryType: "Transfer",
                    TaskNo: Text(_movBase.taskNo),
                    EntryNoALM: tr.entryNoALM,
                    EntryNoMOV: Blank(),
                    TgEditado: false
                }
            )
        )
    )
);

// ============================================
// 3) VALIDAR QUE HAY ENTRY NOS PARA CONSUMO
// ============================================
If(
    varContinuarEntrega,
    If(
        CountRows(Filter(colTransferResult, ok = true And entryNoALM > 0)) = 0,
        Notify("No se obtuvieron EntryNo destino para consumo", NotificationType.Error, 6000);
        Set(varContinuarEntrega, false)
    )
);

// ============================================
// 4) CONSUMO EN BC POR OBRA/TAREA
// ============================================
If(
    varContinuarEntrega,
    ForAll(
        Distinct(
            Filter(colTransferResult, ok = true And entryNoALM > 0),
            destinationJobNo & "|" & destinationJobTaskNo
        ) As grp,
        With(
            {
                _jobGrupo: First(Split(Text(grp.Value), "|")).Value,
                _taskGrupo: Last(Split(Text(grp.Value), "|")).Value
            },
            With(
                {
                    _entriesGrupo: Concat(
                        Filter(
                            colTransferResult,
                            ok = true And
                            entryNoALM > 0 And
                            destinationJobNo = _jobGrupo And
                            destinationJobTaskNo = _taskGrupo
                        ),
                        Text(entryNoALM),
                        ","
                    )
                },
                If(
                    IsBlank(_entriesGrupo),
                    Collect(
                        colConsumoErrores,
                        {
                            jobNo: _jobGrupo,
                            taskNo: _taskGrupo,
                            errorMessage: "No se pudo construir la lista de EntryNo"
                        }
                    ),
                    With(
                        {
                            _consumoResGrupo: IfError(
                                Patch(
                                    'materialConsumptionOperations (adelante/inventory/v1.0)',
                                    First('materialConsumptionOperations (adelante/inventory/v1.0)'),
                                    {
                                        itemLedgerEntryNos: _entriesGrupo,
                                        jobNo: _jobGrupo,
                                        jobTaskNo: _taskGrupo,
                                        documentNo: _NewDocNo,
                                        executeConsumption: true
                                    }
                                ),
                                Blank()
                            )
                        },
                        If(
                            IsBlank(_consumoResGrupo) Or _consumoResGrupo.success = false,
                            Collect(
                                colConsumoErrores,
                                {
                                    jobNo: _jobGrupo,
                                    taskNo: _taskGrupo,
                                    errorMessage: Coalesce(Text(_consumoResGrupo.result), "Sin respuesta")
                                }
                            ),
                            ForAll(
                                Table(ParseJSON(Text(_consumoResGrupo.result))) As r,
                                Collect(
                                    colPosteo,
                                    {
                                        itemNoPost: Text(r.Value.itemNo),
                                        entryNoPost: Value(r.Value.entryNo),
                                        locationCodePost: Text(r.Value.locationCode),
                                        documentNoPost: Text(r.Value.documentNo),
                                        quantityPost: Value(r.Value.quantity)
                                    }
                                )
                            )
                        )
                    )
                )
            )
        )
    )
);

If(
    CountRows(colConsumoErrores) > 0,
    Notify(
        CountRows(colConsumoErrores) & " grupo(s) fallaron en consumo: " & First(colConsumoErrores).errorMessage,
        NotificationType.Error,
        8000
    );
    Set(varContinuarEntrega, false)
);

If(
    varContinuarEntrega,
    If(
        CountRows(colPosteo) = 0,
        Notify("No se generaron movimientos de consumo", NotificationType.Error, 6000);
        Set(varContinuarEntrega, false),
        Notify(
            CountRows(colPosteo) & " movimientos de consumo registrados correctamente",
            NotificationType.Success,
            4000
        );
        Set(varProcesoExitoso, true)
    )
);

// ============================================
// 5.1) ACTUALIZAR DETALLE CON EntryNoMOV
// ============================================
If(
    varProcesoExitoso,
    ForAll(
        Filter(colTransferResult, ok = true And entryNoALM > 0) As tr,
        Patch(
            BoletaSalidaDET,
            LookUp(
                BoletaSalidaDET,
                IDBoletaSalida = _nuevaBoleta.IDBoletaSalida And
                itemNo = tr.itemNo And
                EntryNoALM = tr.entryNoALM
            ),
            {
                EntryNoMOV: Coalesce(
                    LookUp(
                        colPosteo,
                        itemNoPost = tr.itemNo And
                        documentNoPost = _NewDocNo And
                        Round(Abs(quantityPost), 4) = Round(Abs(tr.quantity), 4)
                    ).entryNoPost,
                    LookUp(
                        colPosteo,
                        itemNoPost = tr.itemNo And
                        documentNoPost = _NewDocNo
                    ).entryNoPost
                )
            }
        )
    )
);

// ============================================
// 6) FIN + LIMPIAR LISTA DE MATERIALES
// ============================================
Set(varLoading, false);

If(
    varProcesoExitoso,
    Clear(colDigitacionDetFinal);
    Clear(colTransferResult);
    Clear(colTransferErrors);
    Clear(colPosteo);
    Clear(colConsumoErrores);
    
Concurrent(
    Refresh('items (v2.0)'),
    Refresh('itemVariants (v2.0)'),
    Refresh('locations (v2.0)'),
    Refresh('jobTasks (adelante/construction/v1.0)')
);

Set(varClearRowsToken, GUID());
Notify("Proceso completado exitosamente", NotificationType.Success, 4000)
);
