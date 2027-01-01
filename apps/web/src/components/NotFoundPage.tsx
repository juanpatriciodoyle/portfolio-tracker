import LegalPage from './LegalPage';

/** An address that is nothing here, with the way home. The server answers the 404 status; this is only the page. */
export default function NotFoundPage() {
  return <LegalPage title="notFound.title" intro="notFound.body" />;
}
