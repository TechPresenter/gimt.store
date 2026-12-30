/**
 * Controls of the visual editor. Everything here has to be inside <ControlsProvider>.
 *
 * Paths are written with dots: "settings.slides.0.title". <SchemaForm basePath="settings"> puts the base in front of every
 * path it reports, and expects `errors` and `focusPath` in the same form, so the caller works with one kind of path.
 */
export { ControlsProvider, useControls, type ControlsValue } from './context';
export { SchemaForm, type SchemaFormProps } from './schema-form';
export { TABS, tabsOf, type Tab } from './schema';
export { newId } from './ids';

export { BackgroundEditor, type BackgroundEditorProps } from './background-editor';
export { ColorPicker, type ColorPickerProps } from './color-picker';
export { FontPicker, type FontPickerProps } from './font-picker';
export { IconPicker, type IconPickerProps } from './icon-picker';
export { ImageField, type ImageFieldProps } from './image-field';
export { ItemList, type ItemListProps } from './item-list';
export { LinkPicker, type LinkPickerProps } from './link-picker';
export { ProductSourceEditor, type ProductSourceEditorProps } from './product-source-editor';

export { SectionThumb } from './section-thumb';
export { SectionLibrary, type SectionLibraryProps } from './section-library';
export { PopupTemplates, type PopupTemplatesProps } from './popup-templates';
export { ThemePresets, type ThemePresetsProps } from './theme-presets';
export { CategoryPictures } from './category-pictures';
export { DeviceChoice, DEVICES, type Device } from './devices';
export { DrawnDevice, drawnScale, placeStyle, type Place } from './place-field';
