import './globals.css';

export const metadata = {
  title: 'Leznard | Business Management & Accounting',
  description: 'A multi-tenant business operations and accounting platform.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
