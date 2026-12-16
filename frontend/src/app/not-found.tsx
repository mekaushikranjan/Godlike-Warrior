import Link from 'next/link';
import { Button, Card } from '@/components/ui/primitives';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <Card className="space-y-4">
        <h1 className="font-display text-4xl font-black italic uppercase">Page Not Found</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-200">
          The page you are looking for does not exist.
        </p>
        <Link href="/">
          <Button className="gold-gradient text-white">Back to Home</Button>
        </Link>
      </Card>
    </div>
  );
}
