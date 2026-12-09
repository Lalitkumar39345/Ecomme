import { KeyRound, Save, User as UserIcon } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { formatDate } from "../utils/format";

interface ProfilePageProps {
  onNotify: (message: string) => void;
}

export function ProfilePage({ onNotify }: ProfilePageProps) {
  const { user, updateProfile } = useAuth();

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [address, setAddress] = useState(user?.address ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEmail(user.email);
    setPhone(user.phone ?? "");
    setAddress(user.address ?? "");
  }, [user]);

  if (!user) return null;

  async function handleSaveDetails(e: FormEvent): Promise<void> {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      await updateProfile({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
      });
      onNotify("Profile details updated successfully.");
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Could not update profile"
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent): Promise<void> {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirm password do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      await updateProfile({
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onNotify("Password updated successfully.");
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : "Could not update password"
      );
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <section className="profile-section">
      <div className="section-head">
        <div>
          <h2>My Profile</h2>
          <p className="muted small">
            Update your personal details, default delivery address, and password.
          </p>
        </div>
      </div>

      <div className="card profile-summary-card">
        <div className="profile-avatar-lg">
          <UserIcon size={22} />
        </div>
        <div className="profile-summary-meta">
          <strong>{user.name}</strong>
          <span className="muted small">
            {user.email} · Login ID #{user.id}
            {user.created_at ? ` · Joined ${formatDate(user.created_at)}` : ""}
          </span>
        </div>
        <span
          className={`status-pill ${
            user.role === "admin" ? "status-shipped" : "status-delivered"
          }`}
        >
          {user.role}
        </span>
      </div>

      <div className="profile-page-grid">
        <form
          className="card form-stack"
          onSubmit={(e) => void handleSaveDetails(e)}
        >
          <h3>Personal & Shipping Details</h3>

          <label className="field">
            <span>Full Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
            />
          </label>

          <label className="field">
            <span>Email (Login ID)</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>

          <label className="field">
            <span>Phone Number</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </label>

          <label className="field">
            <span>Default Delivery Address</span>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/Flat no, Street, City, State, PIN"
            />
          </label>

          {profileError && <div className="alert-error">{profileError}</div>}

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={savingProfile}
            >
              <Save size={16} />
              <span>{savingProfile ? "Saving..." : "Save Profile"}</span>
            </button>
          </div>
        </form>

        <form
          className="card form-stack"
          onSubmit={(e) => void handleChangePassword(e)}
        >
          <h3>{user.hasPassword === false ? "Set Account Password" : "Change Password"}</h3>

          {user.hasPassword !== false && (
            <label className="field">
              <span>Current Password</span>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
              />
            </label>
          )}

          <label className="field">
            <span>New Password</span>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 6 characters"
            />
          </label>

          <label className="field">
            <span>Confirm New Password</span>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </label>

          {passwordError && <div className="alert-error">{passwordError}</div>}

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-outline"
              disabled={savingPassword}
            >
              <KeyRound size={16} />
              <span>
                {savingPassword ? "Updating..." : "Update Password"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
