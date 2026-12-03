<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'role', 'position', 'phone', 'is_active', 'permissions', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Default permission flags for staff/cashier accounts.
     *
     * @return array<string, bool>
     */
    public static function defaultPermissions(string $role = 'cashier'): array
    {
        if (in_array($role, ['owner', 'superadmin'], true)) {
            return [
                'can_access_pos' => true,
                'can_view_sales_overview' => true,
                'can_view_history' => true,
                'can_access_inventory' => true,
                'can_record_waste' => true,
                'can_access_finance' => true,
                'can_void_sales' => true,
                'can_give_discount' => true,
            ];
        }

        return [
            'can_access_pos' => true,
            'can_view_sales_overview' => true,
            'can_view_history' => true,
            'can_access_inventory' => false,
            'can_record_waste' => false,
            'can_access_finance' => false,
            'can_void_sales' => false,
            'can_give_discount' => true,
        ];
    }

    /**
     * Resolve effective permissions for this user.
     *
     * @return array<string, bool>
     */
    public function effectivePermissions(): array
    {
        $defaults = self::defaultPermissions($this->role);
        if ($this->isOwner()) {
            return $defaults;
        }

        $saved = is_array($this->permissions) ? $this->permissions : [];

        return array_merge($defaults, array_map('boolval', $saved));
    }

    public function hasPermission(string $key): bool
    {
        if ($this->isOwner()) {
            return true;
        }

        $perms = $this->effectivePermissions();

        return (bool) ($perms[$key] ?? false);
    }

    public function isOwner(): bool
    {
        return in_array($this->role, ['owner', 'superadmin'], true);
    }

    public function isSuperAdmin(): bool
    {
        return $this->role === 'superadmin';
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'permissions' => 'array',
        ];
    }
}
