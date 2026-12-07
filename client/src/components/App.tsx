import type React from "react";
import { ToastContainer } from "react-toastify";

import Footer from "./Footer";
import Form from "./Form";
import Header from "./Header";

const App: React.FC = () => (
  <div className="flex flex-col items-center justify-center min-h-screen py-8">
    <Header />
    <Form />
    <Footer />
    <ToastContainer />
  </div>
);

export default App;
