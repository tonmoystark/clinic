import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function DoctorDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Doctor Command Center
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage branches, staff, live chamber queues, and clinical consultations.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Live Queue Workspace</CardTitle>
          <CardDescription>
            Branch &amp; Employee management comes in Phase 4, and the Live Token
            Board will be mounted here in Phase 5.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
