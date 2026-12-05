import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function PatientDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Patient Portal
        </h1>
        <p className="text-sm text-muted-foreground">
          Track your live token, book appointments, and view your prescriptions
          and reports.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Live Token Tracker</CardTitle>
          <CardDescription>
            Your active token card, masked waiting-room queue, and booking flow
            will be built here in Phase 6.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
