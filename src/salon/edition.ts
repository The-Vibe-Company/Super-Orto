export type Edition = {
  online: boolean
  demo: string
  qr: string
  asset: (path: string) => string
}
