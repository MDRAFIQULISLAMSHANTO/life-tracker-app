'use client'

import { Download } from 'lucide-react'
import { Button } from '../ui'

/** Opens the print dialog, whose "Save as PDF" makes the file. The page title becomes the file name. */
export function printInvoice(name) {
  const previous = document.title
  document.title = name || previous
  window.addEventListener('afterprint', () => { document.title = previous }, { once: true })
  window.print()
}

export default function PrintButton({ name, ...props }) {
  return <Button {...props} onClick={() => printInvoice(name)}><Download className="h-4 w-4" /> Save PDF / Print</Button>
}
