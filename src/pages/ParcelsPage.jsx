import MisParcelas from '../components/parcelas/MisParcelas'

export default function ParcelsPage() {
  return <div className="page-shell stack">
    <div className="page-heading">
      <span className="eyebrow">GESTIÓN AGRÍCOLA</span>
      <h1>Mis parcelas</h1>
      <p>Consulta y actualiza la información de tus parcelas. Los cambios se guardan en tu cuenta.</p>
    </div>
    <MisParcelas />
  </div>
}
