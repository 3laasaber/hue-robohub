import next from "eslint-config-next";

const config = [
  { ignores: [".next/**", "node_modules/**", "storage/**", "load-tests/**", "drizzle/**", "public/sw.js", "public/app/sw.js", "supabase/functions/**", ".static-build/**", "out-static/**", "mobile/node_modules/**", "mobile/*/www/**", "mobile/*/android/**", "mobile/*/ios/**", "studio/**"] },
  ...next,
  {
    rules: {
      "@next/next/no-img-element": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
      "react-hooks/immutability": "off",
      // An effect's return value is its cleanup. Newer browsers return promises from these calls,
      // and React then calls the promise and the page crashes ("i is not a function").
      "no-restricted-syntax": [
        "error",
        ...["ArrowFunctionExpression > CallExpression", "ArrowFunctionExpression > ChainExpression > CallExpression"].map((path) => ({
          selector: `CallExpression[callee.name=/^use(Layout)?Effect$/] > ${path}[callee.property.name=/^(scrollIntoView|play|requestFullscreen)$/]`,
          message: "Put this call in braces: an effect must return nothing or a cleanup function, and this call returns a promise in newer browsers.",
        })),
      ],
    },
  },
];
export default config;
