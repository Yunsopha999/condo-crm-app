import './globals.css';
import { AuthProvider } from '../components/AuthProvider';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="km">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}