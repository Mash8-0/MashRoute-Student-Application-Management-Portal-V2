import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "../components/ui/dialog";
import { Outlet } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { useLocation } from "react-router-dom";
import Sidebar from "../components/common/Sidebar";
import Navbar from "../components/common/Navbar";
import { Toaster } from "../components/ui/toast";
import { useSocket } from "../hooks/useSocket";

export default function AppLayout() {
  useSocket(); // initialise real-time connection for this session
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const [mobileMenu, setMobileMenu] = useState(false);
  useEffect(() => setMobileMenu(false), [location.pathname]);

  return (
    <div className="portal-shell flex h-dvh overflow-hidden bg-background">
      <a href="#main-content" className="skip-link sr-only fixed left-3 top-3 z-[200] rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only">Skip to main content</a>
      <div className="portal-navigation hidden h-full md:block">
        <Sidebar />
      </div>
      <Dialog open={mobileMenu} onOpenChange={setMobileMenu}>
        <DialogContent className="left-0 top-0 h-dvh w-[280px] max-w-[90vw] translate-x-0 translate-y-0 gap-0 rounded-none p-0 md:hidden">
          <DialogTitle className="sr-only">Main navigation</DialogTitle>
          <DialogDescription className="sr-only">
            Choose a MashRoute workspace.
          </DialogDescription>
          <Sidebar mobile onNavigate={() => setMobileMenu(false)} />
        </DialogContent>
      </Dialog>
      <div className="portal-body flex min-w-0 flex-1 flex-col overflow-hidden">
        <Navbar onMenu={() => setMobileMenu(true)} />
        <main id="main-content" tabIndex={-1} className="portal-main flex-1 overflow-y-auto focus:outline-none">
          <motion.div
            key={location.pathname}
            initial={reducedMotion || location.pathname === '/finance' ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reducedMotion ? 0 : 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="app-page-content p-3 space-y-6 sm:p-6"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
      <Toaster />
    </div>
  );
}
