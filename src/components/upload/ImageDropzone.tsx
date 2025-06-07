import React, { useState, useCallback, useRef, useEffect } from "react";
import { Upload, X, GripVertical } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { toast } from "@/components/ui/sonner";

interface ImageFile {
  id: string;
  src: string;
  name: string;
  size: number;
}

interface ImageDropzoneProps {
  onImagesChange: (images: ImageFile[]) => void;
  initialImages: ImageFile[];
  maxImages?: number;
  maxSizeMB?: number;
}

const ImageDropzone = React.memo(
  ({
    onImagesChange,
    initialImages,
    maxImages = 10,
    maxSizeMB = 5,
  }: ImageDropzoneProps) => {
    const { t } = useLanguage();
    const [isDragOver, setIsDragOver] = useState(false);
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
    const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const isInitialMount = useRef(true);

    // Debug log when initialImages changes
    useEffect(() => {
      if (!isInitialMount.current) {
        console.log("ImageDropzone: initialImages changed:", {
          count: initialImages.length,
          images: initialImages.map((img) => ({ id: img.id, name: img.name })),
        });
      } else {
        console.log(
          "ImageDropzone: Initial mount with",
          initialImages.length,
          "images"
        );
        isInitialMount.current = false;
      }
    }, [initialImages]);

    // Memoize validateFile to prevent unnecessary recreations
    const validateFile = useCallback(
      (file: File): boolean => {
        console.log("Validating file:", {
          name: file.name,
          type: file.type,
          size: file.size,
          maxSizeMB,
        });

        const validTypes = [
          "image/jpeg",
          "image/jpg",
          "image/png",
          "image/webp",
        ];
        const isValidType = validTypes.includes(file.type);
        const isValidSize = file.size <= maxSizeMB * 1024 * 1024;

        if (!isValidType) {
          console.warn("Invalid file type:", file.type);
          toast.error(`${file.name}: ${t("invalidImageFormat")}`);
          return false;
        }
        if (!isValidSize) {
          console.warn("File too large:", file.size);
          toast.error(`${file.name}: ${t("imageTooLarge")}`);
          return false;
        }

        console.log("File validation passed:", file.name);
        return true;
      },
      [maxSizeMB, t]
    );

    // Convert file to base64
    const fileToBase64 = useCallback((file: File): Promise<string> => {
      console.log("Converting file to base64:", file.name);
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          if (e.target?.result && typeof e.target.result === "string") {
            console.log("File converted successfully:", file.name);
            resolve(e.target.result);
          } else {
            console.error("Failed to read file:", file.name);
            reject(new Error("Failed to read file"));
          }
        };
        reader.onerror = (error) => {
          console.error("Error reading file:", file.name, error);
          reject(new Error("Error reading file"));
        };
        reader.readAsDataURL(file);
      });
    }, []);

    // Process files
    const processFiles = useCallback(
      async (files: FileList) => {
        console.log("Processing files:", {
          filesCount: files.length,
          currentImagesCount: initialImages.length,
          maxImages,
        });

        const fileArray = Array.from(files);
        console.log(
          "File array:",
          fileArray.map((f) => ({ name: f.name, type: f.type, size: f.size }))
        );

        const validFiles = fileArray.filter(validateFile);
        console.log(
          "Valid files:",
          validFiles.map((f) => f.name)
        );

        if (validFiles.length === 0) {
          console.log("No valid files to process");
          return;
        }

        // Check if adding these files would exceed the maximum limit
        if (initialImages.length + validFiles.length > maxImages) {
          console.warn("Max images limit would be exceeded:", {
            current: initialImages.length,
            adding: validFiles.length,
            max: maxImages,
          });
          toast.error(t("maxImagesReached"));
          return;
        }

        try {
          setIsProcessing(true);
          console.log("Starting file processing...");

          const processedImages = await Promise.all(
            validFiles.map(async (file) => {
              try {
                console.log("Processing file:", file.name);
                const base64 = await fileToBase64(file);
                const imageFile = {
                  id: `${Date.now()}-${Math.random()}`,
                  src: base64,
                  name: file.name,
                  size: file.size,
                };
                console.log("File processed successfully:", file.name);
                return imageFile;
              } catch (error) {
                console.error("Error processing file:", file.name, error);
                toast.error(`${file.name}: ${t("errorProcessingImage")}`);
                return null;
              }
            })
          );

          console.log("All files processed:", {
            total: processedImages.length,
            successful: processedImages.filter((img) => img !== null).length,
          });

          const successfulUploads = processedImages.filter(
            (img): img is ImageFile => img !== null
          );
          const newImages = [...initialImages, ...successfulUploads].slice(
            0,
            maxImages
          );

          console.log("Updating images:", {
            previousCount: initialImages.length,
            newCount: newImages.length,
            added: successfulUploads.length,
          });

          onImagesChange(newImages);
        } catch (error) {
          console.error("Error in processFiles:", error);
          toast.error(t("errorProcessingImage"));
        } finally {
          setIsProcessing(false);
          console.log("File processing completed");
        }
      },
      [initialImages, onImagesChange, maxImages, t, validateFile, fileToBase64]
    );

    // Handle drag and drop for file upload
    const handleDrop = useCallback(
      (e: React.DragEvent<HTMLDivElement>) => {
        console.log("File drop event triggered");
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);

        const files = e.dataTransfer.files;
        console.log("Dropped files:", {
          count: files.length,
          files: Array.from(files).map((f) => ({
            name: f.name,
            type: f.type,
            size: f.size,
          })),
        });

        if (files.length > 0) {
          processFiles(files);
        }
      },
      [processFiles]
    );

    const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(true);
    }, []);

    const handleDragLeave = useCallback(
      (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
      },
      []
    );

    // Handle click to select files
    const handleClick = useCallback(() => {
      console.log("Dropzone clicked");
      fileInputRef.current?.click();
    }, []);

    const handleFileSelect = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        console.log("File input change event");
        const files = e.target.files;
        if (files && files.length > 0) {
          console.log("Files selected:", {
            count: files.length,
            files: Array.from(files).map((f) => ({
              name: f.name,
              type: f.type,
              size: f.size,
            })),
          });
          processFiles(files);
        }
        // Reset input value to allow selecting the same file again
        e.target.value = "";
      },
      [processFiles]
    );

    // Remove image
    const removeImage = useCallback(
      (id: string) => {
        console.log("Removing image:", id);
        const newImages = initialImages.filter((img) => img.id !== id);
        console.log("Images after removal:", {
          previousCount: initialImages.length,
          newCount: newImages.length,
        });
        onImagesChange(newImages);
      },
      [initialImages, onImagesChange]
    );

    // Handle drag start for reordering
    const handleDragStart = useCallback(
      (e: React.DragEvent<HTMLDivElement>, index: number) => {
        setDraggedIndex(index);
        e.dataTransfer.effectAllowed = "move";
      },
      []
    );

    // Handle drag over for reordering
    const handleImageDragOver = useCallback(
      (e: React.DragEvent<HTMLDivElement>, index: number) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverIndex(index);
      },
      []
    );

    // Handle drop for reordering
    const handleImageDrop = useCallback(
      (e: React.DragEvent<HTMLDivElement>, dropIndex: number) => {
        e.preventDefault();
        e.stopPropagation();

        if (draggedIndex === null || draggedIndex === dropIndex) {
          setDraggedIndex(null);
          setDragOverIndex(null);
          return;
        }

        const newImages = [...initialImages];
        const draggedImage = newImages[draggedIndex];

        // Remove dragged item
        newImages.splice(draggedIndex, 1);
        // Insert at new position
        newImages.splice(dropIndex, 0, draggedImage);

        onImagesChange(newImages);
        setDraggedIndex(null);
        setDragOverIndex(null);
      },
      [draggedIndex, initialImages, onImagesChange]
    );

    const handleDragEnd = useCallback(() => {
      setDraggedIndex(null);
      setDragOverIndex(null);
    }, []);

    return (
      <div className="w-full space-y-4">
        {/* Drop Zone */}
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={handleClick}
          className={`
          border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-all duration-200
          ${
            isDragOver
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-primary hover:bg-muted/5"
          }
          ${isProcessing ? "opacity-50 cursor-not-allowed" : ""}
        `}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/jpg,image/png,image/webp"
            onChange={handleFileSelect}
            className="hidden"
            disabled={isProcessing}
          />

          <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />

          <div className="space-y-2">
            <p className="text-lg font-medium text-foreground">
              {isProcessing
                ? t("processingImages")
                : isDragOver
                ? t("dropImagesHereMultiple")
                : t("dragDropImages")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("dragDropImage")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("maxImagesReached").replace("5", maxImages.toString())}
            </p>
          </div>
        </div>

        {/* Image Preview Grid */}
        {initialImages.length > 0 && (
          <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 max-w-3xl">
            {initialImages.map((image, index) => (
              <div
                key={image.id}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleImageDragOver(e, index)}
                onDrop={(e) => handleImageDrop(e, index)}
                onDragEnd={handleDragEnd}
                className={`
                relative group bg-background rounded-lg border-2 transition-all duration-200 cursor-move
                max-w-[200px] mx-auto w-full
                ${draggedIndex === index ? "opacity-50 scale-95" : ""}
                ${
                  dragOverIndex === index && draggedIndex !== index
                    ? "border-primary scale-105"
                    : "border-muted-foreground/25"
                }
                hover:border-primary hover:shadow-md
              `}
              >
                {/* Drag Handle */}
                <div className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
                  <div className="bg-background/80 rounded p-0.5">
                    <GripVertical className="h-3 w-3 text-foreground" />
                  </div>
                </div>

                {/* Remove Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    removeImage(image.id);
                  }}
                  className="absolute top-1 right-1 opacity-100 transition-opacity duration-200 z-10"
                >
                  <div className="bg-destructive hover:bg-destructive/90 rounded-full p-0.5 transition-colors duration-200">
                    <X className="h-3 w-3 text-destructive-foreground" />
                  </div>
                </button>

                {/* Image */}
                <div className="aspect-square p-1">
                  <img
                    src={image.src}
                    alt={image.name}
                    className="w-full h-full object-contain rounded-md"
                    draggable={false}
                  />
                </div>

                {/* Image Info */}
                <div className="p-1 border-t border-muted flex flex-col items-center justify-center">
                  <p
                    className="text-[10px] text-muted-foreground truncate"
                    title={image.name}
                  >
                    {image.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {(image.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Image Count */}
        {initialImages.length > 0 && (
          <div className="text-center">
            <p className="text-sm text-muted-foreground">
              {initialImages.length} {t("images")}
            </p>
          </div>
        )}
      </div>
    );
  }
);

ImageDropzone.displayName = "ImageDropzone";

export default ImageDropzone;
