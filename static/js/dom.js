"use strict";

/**
 * Shorthand element lookup by id.
 * @param {string} id
 */
function $(id) {
  return document.getElementById(id);
}

/**
 * Toggle element visibility via the `.hidden` utility class.
 * @param {string} id
 * @param {boolean} on
 */
function visible(id, on) {
  $(id).classList.toggle("hidden", !on);
}

/**
 * Create an inline SVG icon referencing a `<symbol>` defined in index.html.
 * @param {string} name
 */
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

/**
 * Create a DOM element with optional class name and text content.
 * @param {string} tag
 * @param {string} className
 * @param {string=} text
 */
function element(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) {
    el.textContent = text;
  }
  return el;
}

/**
 * Trigger a client-side file download.
 * @param {string} content
 * @param {string} filename
 * @param {string} mime
 */
function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
