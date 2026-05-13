/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from '@/components/Layout';
import Dashboard from '@/pages/Dashboard';
import Billing from '@/pages/Billing';
import SalesBills from '@/pages/SalesBills';
import GstBills from '@/pages/GstBills';
import GstStockIn from '@/pages/GstStockIn';
import GstReport from '@/pages/GstReport';
import Login from '@/pages/Login';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/bills" element={<SalesBills />} />
          <Route path="/gst-bills" element={<GstBills />} />
          <Route path="/gst-stock" element={<GstStockIn />} />
          <Route path="/gst-report" element={<GstReport />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
