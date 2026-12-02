@php($uiTheme = \App\Models\ShopSetting::current()->ui_theme ?? 'klein')
<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" data-dc-theme="{{ $uiTheme }}" class="{{ $uiTheme === 'midnight' ? 'dark' : '' }}">
    <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="csrf-token" content="{{ csrf_token() }}" />
        <link rel="icon" type="image/jpeg" href="/streetside-logo.jpg" />
        <title inertia>{{ config('app.name', 'Streetside Café') }}</title>
        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx'])
        @inertiaHead
    </head>
    <body class="dc-theme font-sans antialiased bg-background text-foreground selection:bg-primary/15">
        @inertia
    </body>
</html>
