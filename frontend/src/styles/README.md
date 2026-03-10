# Design System Documentation

This directory contains the centralized design system for the application. The design system uses CSS custom properties (variables) to ensure consistency across all components and pages.

## Overview

The design system is defined in `design-system.css` and imported globally in `index.css`. All design tokens (colors, spacing, typography, etc.) are available as CSS variables throughout the application.

## Usage

### Importing the Design System

The design system is automatically imported in `frontend/src/index.css`:

```css
@import './styles/design-system.css';
```

All variables are available globally in any CSS file.

### Using Variables

Instead of hardcoded values, use CSS variables:

```css
/* ❌ Bad - Hardcoded values */
.my-component {
  padding: 2rem;
  color: #333;
  font-size: 1.5rem;
}

/* ✅ Good - Using design system variables */
.my-component {
  padding: var(--spacing-xl);
  color: var(--color-text-primary);
  font-size: var(--font-size-h3);
}
```

## Design Tokens

### Typography

#### Font Sizes
- `--font-size-h1`: 2.5rem (40px)
- `--font-size-h2`: 2rem (32px)
- `--font-size-h3`: 1.5rem (24px)
- `--font-size-h4`: 1.25rem (20px)
- `--font-size-body`: 1rem (16px)
- `--font-size-small`: 0.875rem (14px)
- `--font-size-label`: 0.875rem (14px)

#### Font Weights
- `--font-weight-normal`: 400
- `--font-weight-medium`: 500
- `--font-weight-semibold`: 600
- `--font-weight-bold`: 700

#### Typography Combinations
Pre-configured typography combinations for headings:
- `--typography-h1`: H1 heading style
- `--typography-h2`: H2 heading style
- `--typography-h3`: H3 heading style
- `--typography-h4`: H4 heading style
- `--typography-body`: Body text style
- `--typography-small`: Small text style
- `--typography-label`: Label text style

**Example:**
```css
h1 {
  font: var(--typography-h1);
}
```

### Spacing

Based on an 8px scale:

- `--spacing-xs`: 0.25rem (4px)
- `--spacing-sm`: 0.5rem (8px)
- `--spacing-md`: 0.75rem (12px)
- `--spacing-base`: 1rem (16px)
- `--spacing-lg`: 1.5rem (24px)
- `--spacing-xl`: 2rem (32px)
- `--spacing-2xl`: 3rem (48px)
- `--spacing-3xl`: 4rem (64px)

#### Component Spacing
- `--spacing-card-padding`: 2rem
- `--spacing-card-padding-large`: 2.5rem
- `--spacing-section-margin`: 2rem
- `--spacing-section-margin-large`: 3rem
- `--spacing-form-group`: 1.5rem
- `--spacing-form-group-large`: 2rem
- `--spacing-element-gap`: 0.75rem
- `--spacing-element-gap-large`: 1rem

### Colors

#### Primary Colors
- `--color-primary`: #1976d2 (Blue)
- `--color-primary-hover`: #1565c0
- `--color-primary-light`: #e3f2fd
- `--color-primary-dark`: #0d47a1

#### Secondary Colors
- `--color-secondary`: #f5f5f5 (Light Gray)
- `--color-secondary-hover`: #e0e0e0
- `--color-secondary-dark`: #ddd

#### Text Colors
- `--color-text-primary`: #1a1a1a (Dark)
- `--color-text-secondary`: #666 (Medium)
- `--color-text-light`: #999 (Light)
- `--color-text-muted`: #888

#### Background Colors
- `--color-bg-primary`: #ffffff (White)
- `--color-bg-secondary`: #fafafa (Light Gray)
- `--color-bg-tertiary`: #f5f5f5
- `--color-bg-hover`: #f9f9f9

#### Border Colors
- `--color-border-light`: #e0e0e0
- `--color-border-medium`: #ddd
- `--color-border-dark`: #bbb

#### Status Colors
- `--color-success`: #388e3c
- `--color-success-light`: #e8f5e9
- `--color-success-dark`: #2e7d32
- `--color-error`: #d32f2f
- `--color-error-light`: #ffebee
- `--color-error-dark`: #c62828
- `--color-warning`: #f57c00
- `--color-warning-light`: #fff3e0
- `--color-warning-dark`: #e65100
- `--color-info`: #2563eb
- `--color-info-light`: #e3f2fd
- `--color-info-dark`: #1976d2

#### Role Badge Colors
- `--color-badge-aru-bg`: #e3f2fd
- `--color-badge-aru-text`: #1976d2
- `--color-badge-acc-bg`: #f3e5f5
- `--color-badge-acc-text`: #7b1fa2
- `--color-badge-alumni-bg`: #e8f5e9
- `--color-badge-alumni-text`: #388e3c

### Component Sizes

#### Buttons
- `--button-height`: 2.75rem (44px)
- `--button-padding-x`: 1.5rem (24px)
- `--button-padding-y`: 0.75rem (12px)
- `--button-border-radius`: 0.5rem (8px)
- `--button-font-size`: 1rem (16px)

#### Inputs
- `--input-height`: 2.75rem (44px)
- `--input-padding-x`: 1rem (16px)
- `--input-padding-y`: 0.875rem (14px)
- `--input-border-radius`: 0.5rem (8px)
- `--input-font-size`: 1rem (16px)

#### Cards
- `--card-padding`: 2rem
- `--card-padding-large`: 2.5rem
- `--card-border-radius`: 0.75rem (12px)
- `--card-border-radius-small`: 0.5rem (8px)
- `--card-shadow`: 0 2px 4px rgba(0, 0, 0, 0.1)
- `--card-shadow-hover`: 0 4px 8px rgba(0, 0, 0, 0.15)

#### Containers
- `--container-max-width`: 1400px
- `--container-max-width-wide`: 1600px
- `--container-padding`: 2rem

### Border Radius

- `--border-radius-sm`: 0.25rem (4px)
- `--border-radius-md`: 0.5rem (8px)
- `--border-radius-lg`: 0.75rem (12px)
- `--border-radius-xl`: 1rem (16px)
- `--border-radius-full`: 9999px (Full circle/pill)

### Shadows

- `--shadow-sm`: 0 1px 2px rgba(0, 0, 0, 0.05)
- `--shadow-md`: 0 2px 4px rgba(0, 0, 0, 0.1)
- `--shadow-lg`: 0 4px 8px rgba(0, 0, 0, 0.15)
- `--shadow-xl`: 0 10px 30px rgba(15, 23, 42, 0.08)
- `--shadow-focus`: 0 0 0 3px rgba(37, 99, 235, 0.2)

### Breakpoints

For reference in JavaScript or media queries:

- `--breakpoint-sm`: 640px
- `--breakpoint-md`: 768px
- `--breakpoint-lg`: 1024px
- `--breakpoint-xl`: 1200px
- `--breakpoint-2xl`: 1400px

**Example:**
```css
@media (max-width: 768px) {
  .my-component {
    padding: var(--spacing-base);
  }
}
```

### Z-Index

Layering system for proper stacking:

- `--z-index-base`: 0
- `--z-index-dropdown`: 1000
- `--z-index-sticky`: 1020
- `--z-index-fixed`: 1030
- `--z-index-modal-backdrop`: 1040
- `--z-index-modal`: 1050
- `--z-index-popover`: 1060
- `--z-index-tooltip`: 1070

### Transitions

- `--transition-fast`: 0.15s ease
- `--transition-base`: 0.2s ease
- `--transition-slow`: 0.3s ease

## Examples

### Creating a Card Component

```css
.my-card {
  background: var(--color-bg-primary);
  padding: var(--card-padding);
  border-radius: var(--card-border-radius);
  box-shadow: var(--card-shadow);
  margin-bottom: var(--spacing-xl);
}

.my-card h2 {
  font: var(--typography-h2);
  color: var(--color-text-primary);
  margin-bottom: var(--spacing-lg);
}

.my-card p {
  font: var(--typography-body);
  color: var(--color-text-secondary);
}
```

### Creating a Button

```css
.my-button {
  height: var(--button-height);
  padding: var(--button-padding-y) var(--button-padding-x);
  background: var(--color-primary);
  color: white;
  border: none;
  border-radius: var(--button-border-radius);
  font-size: var(--button-font-size);
  cursor: pointer;
  transition: all var(--transition-base);
}

.my-button:hover {
  background: var(--color-primary-hover);
}
```

### Creating a Form Input

```css
.my-input {
  height: var(--input-height);
  padding: var(--input-padding-y) var(--input-padding-x);
  border: 1px solid var(--color-border-medium);
  border-radius: var(--input-border-radius);
  font-size: var(--input-font-size);
  color: var(--color-text-primary);
}

.my-input:focus {
  outline: none;
  border-color: var(--color-info);
  box-shadow: var(--shadow-focus);
}
```

## Best Practices

1. **Always use variables** instead of hardcoded values
2. **Use semantic variable names** (e.g., `--color-text-primary` instead of `--color-gray-900`)
3. **Follow the spacing scale** (8px base) for consistency
4. **Use typography combinations** for headings when possible
5. **Test responsive breakpoints** using the defined breakpoint variables
6. **Maintain consistency** by reusing existing variables rather than creating new ones

## Migration Guide

When updating existing stylesheets:

1. Replace hardcoded colors with color variables
2. Replace hardcoded spacing with spacing variables
3. Replace hardcoded font sizes with typography variables
4. Replace hardcoded border radius with border radius variables
5. Replace hardcoded shadows with shadow variables
6. Test thoroughly to ensure visual consistency

## Maintenance

- All design tokens are centralized in `design-system.css`
- Changes to the design system should be made in this file
- Test changes across all pages to ensure consistency
- Document any new variables added to the system

