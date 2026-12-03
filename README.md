# optic-hub-test

Test repository.


## Optical Shop Manager

Vite + React + TypeScript. Requires Node 20.19+ or 22.12+.

    npm install
    npm run dev       # http://localhost:5173
    npm run build     # type check and production build in dist/

### Pages
- **Dashboard**: month sales, orders and average order vs last month, balance to collect, sales chart (7/30/90 days),
  order status, order board (send to lab → ready → delivered), revenue by consultant, best sellers
- **Customers**: salutation, name, gender, age group, two phone numbers, email, city, and a full prescription
  (distance, near, ADD and contact lens rows per eye, with VA and PD)
- **Orders**: items, discount, tax, amount paid, status, prescription, printable invoice
- **Consultants**: the same contact details plus role (optometrist or ophthalmologist), fee, available days
- **Settings**: shop details, currency, tax, backup export/import, reset

Lists are searchable cards with a ⋮ menu for edit and delete. The layout works from 320px phones up to desktops,
with a light and a dark theme.

### Data
Everything is saved in the browser's localStorage. There is no server or login,
so data is not shared between computers. The app starts with made-up sample data;
clear it from Settings > Delete all records.
