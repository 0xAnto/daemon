import { Routes, Route, Navigate } from 'react-router-dom'
import Workspace from '@/pages/Workspace'
import MemoryPage from '@/pages/Memory'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Workspace />} />
      <Route path="/memory" element={<MemoryPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
