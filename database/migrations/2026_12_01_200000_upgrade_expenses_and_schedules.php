<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shop_settings', function (Blueprint $table) {
            if (! Schema::hasColumn('shop_settings', 'daily_profit_goal')) {
                $table->decimal('daily_profit_goal', 12, 2)->default(2000)->after('tax_rate');
            }
            if (! Schema::hasColumn('shop_settings', 'monthly_profit_goal')) {
                $table->decimal('monthly_profit_goal', 12, 2)->default(25000)->after('daily_profit_goal');
            }
            if (! Schema::hasColumn('shop_settings', 'closed_weekdays')) {
                $table->json('closed_weekdays')->nullable()->after('monthly_profit_goal');
            }
        });

        if (! Schema::hasTable('recurring_expense_schedules')) {
            Schema::create('recurring_expense_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('expense_category_id')->constrained();
            $table->string('title');
            $table->string('supplier')->nullable();
            $table->string('frequency', 20); // daily, weekly, monthly, quarterly, yearly
            $table->string('amount_type', 20)->default('fixed'); // fixed, variable
            $table->decimal('amount', 12, 2)->default(0);
            $table->boolean('use_estimate')->default(false);
            $table->string('daily_mode', 20)->default('calendar'); // calendar, business_days
            $table->unsignedTinyInteger('weekday')->nullable(); // 0=Sun..6=Sat
            $table->unsignedTinyInteger('day_of_month')->nullable(); // 1..31
            $table->string('allocation_mode', 20)->default('single_day'); // single_day, calendar_days, business_days
            $table->date('start_date');
            $table->date('end_date')->nullable();
            $table->date('next_run_date')->nullable()->index();
            $table->string('status', 20)->default('active')->index(); // active, paused, ended
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
            });
        }

        Schema::table('expenses', function (Blueprint $table) {
            if (! Schema::hasColumn('expenses', 'supplier')) {
                $table->string('supplier')->nullable()->after('title');
            }
            if (! Schema::hasColumn('expenses', 'coverage_start_date')) {
                $table->date('coverage_start_date')->nullable()->after('date_incurred');
            }
            if (! Schema::hasColumn('expenses', 'coverage_end_date')) {
                $table->date('coverage_end_date')->nullable()->after('coverage_start_date');
            }
            if (! Schema::hasColumn('expenses', 'due_date')) {
                $table->date('due_date')->nullable()->index()->after('date_paid');
            }
            if (! Schema::hasColumn('expenses', 'allocation_mode')) {
                $table->string('allocation_mode', 20)->default('single_day')->after('allocation_rule');
            }
            if (! Schema::hasColumn('expenses', 'is_estimated')) {
                $table->boolean('is_estimated')->default(false)->after('allocation_days');
            }
            if (! Schema::hasColumn('expenses', 'actualized_at')) {
                $table->timestamp('actualized_at')->nullable()->after('is_estimated');
            }
            if (! Schema::hasColumn('expenses', 'recurring_schedule_id')) {
                $table->foreignId('recurring_schedule_id')->nullable()->after('actualized_at')
                    ->constrained('recurring_expense_schedules')->nullOnDelete();
            }
            if (! Schema::hasColumn('expenses', 'scheduled_for_date')) {
                $table->date('scheduled_for_date')->nullable()->after('recurring_schedule_id');
            }
            if (! Schema::hasColumn('expenses', 'source_type')) {
                $table->string('source_type', 40)->nullable()->after('scheduled_for_date');
            }
            if (! Schema::hasColumn('expenses', 'source_id')) {
                $table->unsignedBigInteger('source_id')->nullable()->after('source_type');
            }
            $table->unique(['recurring_schedule_id', 'scheduled_for_date'], 'exp_sched_date_unique');
        });

        if (! Schema::hasTable('expense_allocations')) {
            Schema::create('expense_allocations', function (Blueprint $table) {
                $table->id();
                $table->foreignId('expense_id')->constrained()->cascadeOnDelete();
                $table->date('allocation_date')->index();
                $table->decimal('amount', 12, 2);
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('expense_allocations');
        Schema::dropIfExists('recurring_expense_schedules');
    }
};
