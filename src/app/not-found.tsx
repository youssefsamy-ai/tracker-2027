import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1>Page not found</h1>
      <Link className="btn btn-primary" href="/">Go to Overview</Link>
    </div>
  );
}
