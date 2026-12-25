import { Link } from 'react-router-dom';
import Header from '@student/components/Header';
import { whatsappLink } from '@student/lib/contact';

export default function NotFound() {
  return (
    <>
      <Header />
      <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4">
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-4">404</h1>
          <p className="text-xl text-gray-600 mb-4">Page not found</p>
          <p className="text-gray-600 mb-4">The link may be old. Start again from home or ask us.</p>
          <div className="flex flex-wrap justify-center gap-6">
            <Link to="/" className="py-3 text-blue-700 underline">Return to Home</Link>
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="py-3 text-blue-700 underline">WhatsApp us</a>
          </div>
        </div>
      </div>
    </>
  );
}
