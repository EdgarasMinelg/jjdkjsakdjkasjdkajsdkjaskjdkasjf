import React, { useState, useEffect } from 'react';
import { User, Lock, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../lib/auth/AuthContext';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import type { Database } from '../../lib/database.types';

type UserData = Database['public']['Tables']['users']['Row'];

interface AccountPageProps {
  role: 'manager' | 'operative';
}

export function AccountPage({ role }: AccountPageProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  
  // Form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  // User data state
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    try {
      if (!user?.id) return;

      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error) throw error;
      setUserData(data);
    } catch (err) {
      console.error('Error fetching user data:', err);
      toast.error('Failed to load user data');
    } finally {
      setLoading(false);
    }
  };

  const validatePasswordChange = () => {
    if (!currentPassword) {
      toast.error('Current password is required');
      return false;
    }

    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return false;
    }

    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return false;
    }

    return true;
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validatePasswordChange()) return;
    
    try {
      setIsSubmitting(true);

      // First verify current password by attempting to sign in
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user?.email || '',
        password: currentPassword,
      });

      if (signInError) {
        toast.error('Current password is incorrect');
        return;
      }

      // Update to new password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) throw updateError;

      // Clear form
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      
      toast.success('Password updated successfully');
    } catch (err) {
      console.error('Error updating password:', err);
      toast.error('Failed to update password');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Logout failed:', error);
      toast.error('Failed to log out');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-3xl font-bold">Account Settings</h1>

      {/* User Information */}
      <div className="bg-card rounded-lg border border-border p-6 space-y-4">
        <div className="flex items-center space-x-2 mb-2">
          <User className="text-primary" size={24} />
          <h2 className="text-xl font-semibold">User Information</h2>
        </div>
        <div className="space-y-3">
          <div>
            <p className="text-sm text-muted-foreground">Name & Role</p>
            <p className="font-medium">
              {userData?.name || 'N/A'} - {userData?.role?.charAt(0).toUpperCase() + userData?.role?.slice(1)}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Email Address</p>
            <p className="font-medium">{userData?.email}</p>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="bg-card rounded-lg border border-border p-6">
        <div className="flex items-center space-x-2 mb-4">
          <Lock className="text-primary" size={24} />
          <h2 className="text-xl font-semibold">Change Password</h2>
        </div>

        <form onSubmit={handlePasswordChange} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="currentPassword" className="block text-sm">
              Current Password
            </label>
            <input
              id="currentPassword"
              type="password"
              className="input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="newPassword" className="block text-sm">
              New Password
            </label>
            <input
              id="newPassword"
              type="password"
              className="input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              disabled={isSubmitting}
              minLength={6}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="confirmPassword" className="block text-sm">
              Confirm New Password
            </label>
            <input
              id="confirmPassword"
              type="password"
              className="input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              disabled={isSubmitting}
              minLength={6}
            />
          </div>

          <Button 
            type="submit" 
            variant="primary" 
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Updating Password...' : 'Change Password'}
          </Button>
        </form>
      </div>

      {/* Logout Button */}
      <div className="flex justify-center pt-4">
        <Button
          variant="primary"
          size="lg"
          className="w-full md:w-auto"
          onClick={handleLogout}
          leftIcon={<LogOut size={20} />}
        >
          Log Out
        </Button>
      </div>
    </div>
  );
}