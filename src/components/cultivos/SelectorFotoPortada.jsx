import { useEffect, useRef, useState } from 'react'
import { validarFotografia } from './validarFotografia.js'

export default function SelectorFotoPortada({ archivo, src, onChange, disabled = false }) {
  const [url, setUrl] = useState(src || '')
  const [error, setError] = useState('')
  const [validando, setValidando] = useState(false)
  const revision = useRef(0)
  useEffect(() => () => { revision.current += 1 }, [])

  useEffect(() => {
    if (!archivo) {
      setUrl(src || '')
      return undefined
    }
    const objectUrl = URL.createObjectURL(archivo)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [archivo, src])

  async function seleccionar(event) {
    const seleccion = event.target.files?.[0]
    event.target.value = ''
    if (!seleccion) return
    const intento = ++revision.current
    setValidando(true)
    try {
      await validarFotografia(seleccion)
      if (revision.current !== intento) return
      setError('')
      onChange(seleccion)
    } catch (fallo) {
      if (revision.current === intento) setError(`${fallo.message} Conservamos la portada anterior, si había una.`)
    } finally { if (revision.current === intento) setValidando(false) }
  }

  return <div className="crop-photo-note">
    {url ? <img className="crop-photo-note__preview" src={url} alt="Vista previa de la foto de portada" /> : <span aria-hidden="true">▣</span>}
    <strong>{archivo ? 'Nueva foto de portada seleccionada' : src ? 'Foto de portada actual' : 'Foto de portada opcional'}</strong>
    <small>JPG o PNG · máximo 5 MiB · se comprimirá antes de subirla</small>
    <label className="base-button base-button--secondary selector-foto__button">
      {src || archivo ? 'Elegir otra foto' : 'Elegir foto de portada'}
      <input className="visually-hidden" type="file" accept="image/jpeg,image/png" onChange={seleccionar} disabled={disabled || validando} aria-describedby={error ? 'portada-error' : undefined} aria-invalid={error ? true : undefined} />
    </label>
    {validando && <small role="status">Comprobando imagen…</small>}
    {error && <small id="portada-error" role="alert">{error}</small>}
  </div>
}
