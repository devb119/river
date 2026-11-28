const numeric = new Intl.NumberFormat('en-AU',{maximumFractionDigits:2,minimumFractionDigits:2})
export const number = (n:number|null|undefined, signed=false) => n == null ? '—' : !Number.isFinite(n) ? '∞' : (signed && n>=0.005 ? '+' : '')+numeric.format(Math.abs(n)<0.005 ? 0 : n)
export const pct = (n:number|null|undefined) => n == null ? '—' : new Intl.NumberFormat('en-AU',{style:'percent',maximumFractionDigits:1}).format(n)
export const integer = (n:number) => n.toLocaleString('en-AU')
export const day = (value:string|undefined, short=false) => value ? new Intl.DateTimeFormat('en-AU',{day:'numeric',month:'short',year:short?undefined:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')) : '—'
export const monthLabel = (value:string) => new Intl.DateTimeFormat('en-AU',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(value+'-01T00:00:00Z'))
export const tone = (value:number|null) => value === null || value===0 ? '' : value>0 ? 'positive' : 'negative'

