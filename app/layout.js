export const metadata = {
  title: 'MDN Metrics Dashboard',
  description: 'Real-time GitHub metrics for MDN repositories',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}