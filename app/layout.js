import './globals.css';

export const metadata = {
  title: 'Tehran Scaffolding Motif',
  description:
    'Immersive motion logo inspired by Tehran industrial scaffolding with minimal aesthetic and electronic audio bed.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
