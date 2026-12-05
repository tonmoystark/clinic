import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function EmployeeDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Reception Queue Desk
        </h1>
        <p className="text-sm text-muted-foreground">
          Register walk-in patients, manage live tokens, and handle branch shifts.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Reception Queue Board</CardTitle>
          <CardDescription>
            Live reception token desk and walk-in registration will be built here
            in Phase 5.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
