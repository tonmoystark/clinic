import React from "react";

const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="min-h-screen flex justify-center items-center bg-slate-900 text-white">
      {children}
    </div>
  );
};

export default AuthLayout;
