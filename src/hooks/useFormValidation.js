import { useRef, useState } from 'react'
import { soloErrores } from '../validation/reglas.js'

// Form-level bubbling runs after existing field handlers. It complements, rather
// than replaces, each form's submit guard and API/result handling.
export default function useFormValidation(values, validar, setErrors) {
  const tocados = useRef(new Set())
  const enviado = useRef(false)
  const formulario = useRef(null)
  const [resumen, setResumen] = useState('')
  const describir = (errors) => Object.values(soloErrores(errors)).join(' ')
  function enfocar(errores) {
    const form = formulario.current
    requestAnimationFrame(() => {
      if (!form?.isConnected) return
      const campo = Array.from(form.elements).find((element) => errores[element.name] && !element.disabled)
      const destino = errores.contexto ? null : campo
      const objetivo = destino || form.querySelector('[data-validation-summary]')
      objetivo?.focus()
    })
  }
  // Solo se llama desde onBlur/onChange, siempre con un campo con nombre
  function mostrar(errores) {
    setErrors((actual) => enviado.current ? soloErrores(errores) : { ...actual, ...Object.fromEntries([...tocados.current].map((name) => [name, errores[name] || undefined])) })
    if (enviado.current) setResumen(describir(errores))
  }
  return {
    resumen,
    mostrarErrores(errores) {
      setErrors(errores)
      setResumen(describir(errores))
      if (Object.keys(soloErrores(errores)).length) enfocar(errores)
    },
    reiniciar() { tocados.current.clear(); enviado.current = false; setResumen('') },
    formProps: {
      onBlur(event) {
        const campo = event.target.name
        if (!campo) return
        tocados.current.add(campo)
        mostrar(validar(values))
      },
      onChange(event) {
        const { name, value, type, checked } = event.target
        if (!name || (!tocados.current.has(name) && !enviado.current)) return
        mostrar(validar({ ...values, [name]: type === 'checkbox' ? checked : value }))
      },
      onSubmitCapture(event) {
        formulario.current = event.currentTarget
        enviado.current = true
        const errores = soloErrores(validar(values))
        setErrors(errores)
        setResumen(describir(errores))
        if (!Object.keys(errores).length) return
        enfocar(errores)
      },
    },
  }
}
