import { useState } from "react";
import { FiLock } from "react-icons/fi";
import api from "../services/api";
import { errorText } from "../utils/response";
import Alert from "./ui/Alert";
import Button from "./ui/Button";
import Card, { CardBody } from "./ui/Card";
import { Field } from "./ui/Field";

export function ChangePasswordForm({ onSuccess }) {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post("change-password/", {
        old_password: oldPassword,
        new_password: newPassword,
      });
      setMessage(data?.message || "Password changed successfully.");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onSuccess?.();
    } catch (err) {
      setError(errorText(err, "Unable to change password."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>
      <Field
        label="Current password"
        type="password"
        value={oldPassword}
        onChange={(e) => setOldPassword(e.target.value)}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="New password"
          type="password"
          minLength={6}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
        <Field
          label="Confirm new password"
          type="password"
          minLength={6}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
      </div>
      <Button type="submit" loading={saving}>
        <FiLock size={14} /> Update password
      </Button>
    </form>
  );
}

export default function ChangePasswordCard() {
  return (
    <Card>
      <CardBody>
        <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">
          Account Security
        </p>
        <h3 className="mb-4 font-display text-lg font-bold text-[#1a2e1f]">
          Change password
        </h3>
        <ChangePasswordForm />
      </CardBody>
    </Card>
  );
}
