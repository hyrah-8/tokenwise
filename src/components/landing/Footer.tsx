import { Logo } from "./Nav";

export function Footer() {
  return (
    <footer className="border-t border-line py-12">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm leading-6 text-muted">
            A free LLM cost optimizer by Meterline, a fictional company created for
            this assignment.
          </p>
        </div>
        <p className="text-sm text-muted">
          Prices from official provider pages. Savings are estimates.
        </p>
      </div>
    </footer>
  );
}
