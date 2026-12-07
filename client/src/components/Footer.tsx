import type React from "react";

const Footer: React.FC = () => {
  return (
    <footer className="flex flex-col justify-center items-center gap-4 mt-6">
      <div className="text-center text-white">
        <p className="max-w-sm">
          Something not working? Feel free to{" "}
          <a
            href="https://github.com/michaelfromorg/bereal-wrapped/issues/new"
            target="_blank"
            rel="noopener noreferrer"
          >
            make an issue on GitHub
          </a>
          .
        </p>
      </div>
      <div className="max-w-sm flex flex-col justify-center items-center space-x-1 text-white">
        <a
          className="text-link hover:text-link-dark focus:outline-none focus:ring-2 focus:ring-link focus:ring-opacity-50"
          href="https://michaeldemar.co"
          target="_blank"
          rel="noopener noreferrer"
        >
          by Michael DeMarco
        </a>
        <a
          className="text-link hover:text-link-dark focus:outline-none focus:ring-2 focus:ring-link focus:ring-opacity-50"
          href="https://buymeacoffee.com/michaelfromyeg"
          target="_blank"
          rel="noopener noreferrer"
        >
          buy me a coffee
        </a>
        <a
          className="text-link hover:text-link-dark focus:outline-none focus:ring-2 focus:ring-link focus:ring-opacity-50"
          href="https://github.com/michaelfromorg/bereal-wrapped"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
      </div>
    </footer>
  );
};

export default Footer;
