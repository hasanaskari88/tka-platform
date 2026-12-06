import type { CSSProperties } from 'react'

export type PublicationSignaturePlacement = { xPercent?: number; yPercent?: number; widthPercent?: number }
export type PublicationAssetLayout = {
  stampX?: number; stampY?: number; stampWidth?: number
  stampXPercent?: number; stampYPercent?: number
  signatureXPercent?: number; signatureYPercent?: number; signatureWidthPercent?: number
  signaturePlacements?: Record<string, PublicationSignaturePlacement>
}

export function getPublicationAssetPlacement(layout: PublicationAssetLayout = {}, kind: 'stamp' | 'signature', signatoryId?: string): CSSProperties {
  const stamp = kind === 'stamp'
  const individual = !stamp && signatoryId ? layout.signaturePlacements?.[signatoryId] : undefined
  const xPercent = stamp ? layout.stampXPercent : individual?.xPercent ?? layout.signatureXPercent
  const yPercent = stamp ? layout.stampYPercent : individual?.yPercent ?? layout.signatureYPercent
  const legacyX = stamp && xPercent === undefined ? layout.stampX || 0 : null
  const legacyY = stamp && yPercent === undefined ? layout.stampY || 0 : null
  const width = stamp ? layout.stampWidth ?? 54 : individual?.widthPercent ?? layout.signatureWidthPercent ?? 72
  return {
    position: 'absolute',
    left: legacyX === null ? 'calc(50% + ' + (xPercent || 0) + '%)' : 'calc(50% + ' + legacyX + 'px)',
    top: legacyY === null ? 'calc(50% + ' + (yPercent || 0) + '%)' : 'calc(50% + ' + legacyY + 'px)',
    transform: 'translate(-50%, -50%)',
    width: width + '%',
    maxHeight: stamp ? 'none' : '72px',
    maxWidth: stamp ? 'none' : '92%',
    objectFit: 'contain',
    pointerEvents: 'none',
  }
}

export function getPublicationAssetPlacementCss(layout: PublicationAssetLayout = {}, kind: 'stamp' | 'signature', signatoryId?: string): string {
  const style = getPublicationAssetPlacement(layout, kind, signatoryId)
  return ['position:absolute', 'left:' + style.left, 'top:' + style.top, 'transform:' + style.transform, 'width:' + style.width, 'max-height:' + style.maxHeight, 'max-width:' + style.maxWidth, 'object-fit:contain', 'pointer-events:none'].join(';')
}

export function formatPublicationDate(value: string): string {
  if (!value) return ''
  const date = new Date(value.length === 10 ? value + 'T00:00:00' : value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(date)
}
