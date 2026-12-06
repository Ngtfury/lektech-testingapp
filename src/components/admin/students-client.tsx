"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserPlus, Upload, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/feedback-table";
import type { SessionUser } from "@/types/domain";

export function StudentsClient({ students }: { students: SessionUser[] }) {
  const router = useRouter();
  const [addOpen, setAddOpen] = React.useState(false);
  const [csvOpen, setCsvOpen] = React.useState(false);

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [regNo, setRegNo] = React.useState("");
  const [csvText, setCsvText] = React.useState(
    "fullName,email,registrationNumber,department,semester,division,batch\nAnanya Rao,ananya@lektech.edu,LT2026010,Computer Science,Semester 4,A,2024-2028"
  );

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        email,
        password: password.trim() || undefined,
        registrationNumber: regNo.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      toast.success(`Student added. Password: ${data.initialCredential}`);
      setAddOpen(false);
      setFullName("");
      setEmail("");
      setPassword("");
      setRegNo("");
      router.refresh();
    } else {
      toast.error(data.error ?? "Failed to create student");
    }
  }

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/students/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv: csvText }),
    });
    const data = await res.json();
    if (res.ok) {
      toast.success(`Imported ${data.created} students (${data.skipped} skipped).`);
      setCsvOpen(false);
      router.refresh();
    } else {
      toast.error(data.error ?? "CSV import failed");
    }
  }

  async function toggleActive(userId: string, isActive: boolean) {
    const res = await fetch("/api/admin/students", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, isActive }),
    });
    if (res.ok) {
      toast.success(isActive ? "Account activated" : "Account deactivated");
      router.refresh();
    }
  }

  async function deleteStudent(userId: string, fullName: string) {
    if (!window.confirm(`Delete student "${fullName}" permanently? This cannot be undone.`)) {
      return;
    }
    const res = await fetch("/api/admin/students", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    if (res.ok) {
      toast.success("Student deleted.");
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error ?? "Failed to delete student");
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Students</h1>
          <p className="text-sm text-muted-foreground">
            Manage student accounts, registration numbers, and bulk CSV enrollment.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Dialog open={csvOpen} onOpenChange={setCsvOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Upload className="h-4 w-4" />
                Bulk CSV Import
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Bulk Import Students (CSV)</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCsvImport} className="space-y-3">
                <Textarea
                  rows={6}
                  className="font-mono text-xs"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
                <Button type="submit" className="w-full">
                  Import Students
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <UserPlus className="h-4 w-4" />
                Add Student
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Provision Student Account</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddStudent} className="space-y-3">
                <div className="space-y-1">
                  <Label>Full Name</Label>
                  <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label>Email</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label>Password</Label>
                  <Input
                    type="password"
                    minLength={6}
                    placeholder="Min 6 characters (leave blank to auto-generate)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Registration Number (optional)</Label>
                  <Input
                    placeholder="Auto-generated if blank"
                    value={regNo}
                    onChange={(e) => setRegNo(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full">
                  Create Account
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Directory ({students.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reg. No</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Dept / Sem</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs">{s.registrationNumber}</TableCell>
                  <TableCell className="font-medium">{s.fullName}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{s.email}</TableCell>
                  <TableCell className="text-xs">
                    {s.department} • {s.semester}
                  </TableCell>
                  <TableCell>
                    <Badge variant={s.isActive ? "success" : "destructive"}>
                      {s.isActive ? "Active" : "Disabled"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleActive(s.id, !s.isActive)}
                    >
                      {s.isActive ? "Disable" : "Activate"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-400 hover:text-red-300"
                      onClick={() => deleteStudent(s.id, s.fullName)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
