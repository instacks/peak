// Builds peak-slider.js, Peak's only script that is a module (`import PeakSlider from
// "@instacks/peak/slider"`): a UMD file for a <script> tag (window.PeakSlider), its minified copy
// and an ES module, each with a source map. The other scripts are copied as they are (build:js).
import terser from "@rollup/plugin-terser";

export default {
  input: "src/js/peak-slider.js",
  output: [
    { file: "dist/peak-slider.js", format: "umd", name: "PeakSlider", sourcemap: true },
    // Keep the /*! header (license and what the script is) in the minified file
    { file: "dist/peak-slider.min.js", format: "umd", name: "PeakSlider", plugins: [terser({ format: { comments: /^!/ } })], sourcemap: true },
    { file: "dist/peak-slider.mjs", format: "esm", sourcemap: true },
  ],
};
