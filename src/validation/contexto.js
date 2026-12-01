export function idServidorValido(id) {
  return (typeof id === 'string' || typeof id === 'number') && /^[0-9]+$/.test(String(id)) && Number.isSafeInteger(Number(id)) && Number(id) > 0
}

export function coincideIdentidad(registro, id) {
  return registro && [registro.id, registro.localId, registro.idLocal].some((valor) => valor != null && String(valor) === String(id))
}

export function contextoFotosValido(detalle, avance, cropId, activityId) {
  return idServidorValido(cropId) && idServidorValido(activityId) &&
    String(detalle?.cultivo?.id) === String(cropId) &&
    String(avance?.id) === String(activityId) &&
    Array.isArray(detalle?.avances) && detalle.avances.some((item) => String(item.id) === String(activityId)) &&
    (avance.cultivoId == null || String(avance.cultivoId) === String(cropId)) &&
    (avance.idCultivo == null || String(avance.idCultivo) === String(cropId))
}
